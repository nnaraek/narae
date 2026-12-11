import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import * as Clipboard from 'expo-clipboard';

import { Crypto, ITER, b64, unb64, type Blob } from '@/lib/cryptoCore';
import { provider } from '@/lib/provider';
import { storage } from '@/lib/storage';
import { secure } from '@/lib/secure';
import { cleanupTemp, pickFile, shareFile } from '@/lib/files';
import { rescheduleAll } from '@/lib/notify';
import { remoteGet, remotePut, remoteDelete } from '@/lib/sync';
import { emptyVault, mergeVaults, newId, normalize, type Attachment, type Item, type Memo, type VaultData } from '@/lib/vault';

const C = new Crypto(provider);
export const crypto = C;

export type Status = 'loading' | 'new' | 'locked' | 'open';
export type SyncState = { busy: boolean; err: string; last: number };

export const GRACE_MS = 60_000;      // 앱을 떠났다가 이 시간 안에 돌아오면 잠그지 않음
export const IDLE_MS = 2 * 60_000;   // 조작이 없으면 잠금
export const CLIP_CLEAR_MS = 30_000; // 복사한 비밀번호는 30초 뒤 지움

type Ctx = {
  status: Status;
  vault: VaultData;
  sync: SyncState;
  bioOn: boolean;
  bioAvailable: boolean;
  createVault(pw: string): Promise<void>;
  importFromServer(name: string, pw: string): Promise<void>;
  unlock(pw: string): Promise<boolean>;
  unlockBio(): Promise<boolean>;
  lock(): void;
  mutate(fn: (v: VaultData) => VaultData): Promise<void>;
  copy(text: string): Promise<void>;
  enableBio(pw: string): Promise<void>;
  disableBio(): Promise<void>;
  enableSync(name: string, pw: string): Promise<void>;
  disableSync(deleteRemote: boolean): Promise<void>;
  syncNow(): Promise<void>;
  exportBackup(): Promise<void>;
  restoreBackup(pw: string): Promise<boolean>;
  addAttachment(memoId: string): Promise<boolean>;
  openAttachment(a: Attachment): Promise<void>;
  removeAttachmentFile(id: string): Promise<void>;
  eraseAll(): Promise<void>;
  touch(): void;
};

const SessionCtx = createContext<Ctx | null>(null);
export const useSession = () => {
  const c = useContext(SessionCtx);
  if (!c) throw new Error('SessionProvider 밖에서 사용됨');
  return c;
};

export function SessionProvider({ children }: { children: React.ReactNode }) {
  const [status, setStatus] = useState<Status>('loading');
  const [vault, setVault] = useState<VaultData>(emptyVault());
  const [sync, setSync] = useState<SyncState>({ busy: false, err: '', last: 0 });
  const [bioOn, setBioOn] = useState(false);
  const [bioAvailable, setBioAvailable] = useState(false);

  const key = useRef<Uint8Array | null>(null);
  const salt = useRef<Uint8Array>(new Uint8Array());
  const iter = useRef(ITER);
  const vaultRef = useRef<VaultData>(emptyVault());
  const syncBusy = useRef(false);
  const syncAgain = useRef(false);
  const syncTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const clipTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const idleTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const leftAt = useRef(0);
  const saveChain = useRef<Promise<void>>(Promise.resolve());

  const setV = (v: VaultData) => { vaultRef.current = v; setVault(v); };

  const sealVault = async (): Promise<Blob> => ({
    v: 1, salt: b64(salt.current), iter: iter.current, ...(await C.sealJson(key.current!, vaultRef.current)),
  });
  const saveLocal = useCallback(() => {
    // 저장이 겹치지 않도록 순서대로
    saveChain.current = saveChain.current.then(async () => { await storage.writeVault(JSON.stringify(await sealVault())); });
    return saveChain.current;
  }, []);

  const refreshBio = useCallback(async () => {
    setBioAvailable(await secure.available());
    setBioOn(await secure.hasKey());
  }, []);

  useEffect(() => {
    (async () => {
      setStatus((await storage.readVault()) ? 'locked' : 'new');
      await refreshBio();
    })();
  }, [refreshBio]);

  const lock = useCallback(() => {
    key.current = null;
    vaultRef.current = emptyVault();
    setVault(emptyVault());
    cleanupTemp();
    setStatus((s) => (s === 'open' ? 'locked' : s));
  }, []);

  const touch = useCallback(() => {
    if (idleTimer.current) clearTimeout(idleTimer.current);
    if (key.current) idleTimer.current = setTimeout(lock, IDLE_MS);
  }, [lock]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') {
        if (leftAt.current && Date.now() - leftAt.current > GRACE_MS) lock();
        leftAt.current = 0;
      } else if (!leftAt.current) leftAt.current = Date.now();
    });
    return () => sub.remove();
  }, [lock]);

  const afterOpen = useCallback(async () => {
    setStatus('open');
    touch();
    rescheduleAll(vaultRef.current).catch(() => {});
    refreshBio();
    if (vaultRef.current.sync) setTimeout(() => void syncNowRef.current(), 300);
  }, [touch, refreshBio]);

  const createVault = useCallback(async (pw: string) => {
    salt.current = C.random(16); iter.current = ITER;
    key.current = await C.deriveKey(pw, salt.current, iter.current);
    setV(emptyVault());
    await saveLocal();
    await secure.deleteKey();
    await afterOpen();
  }, [saveLocal, afterOpen]);

  const unlock = useCallback(async (pw: string) => {
    const text = await storage.readVault();
    if (!text) return false;
    const blob = JSON.parse(text) as Blob;
    const k = await C.deriveKey(pw, unb64(blob.salt), blob.iter);
    try {
      const v = normalize(await C.openJson<VaultData>(k, blob));
      key.current = k; salt.current = unb64(blob.salt); iter.current = blob.iter;
      setV(v);
    } catch { return false; }
    await afterOpen();
    return true;
  }, [afterOpen]);

  const unlockBio = useCallback(async () => {
    const stored = await secure.getKey();
    const text = await storage.readVault();
    if (!stored || !text) return false;
    const blob = JSON.parse(text) as Blob;
    try {
      const k = unb64(stored);
      const v = normalize(await C.openJson<VaultData>(k, blob));
      key.current = k; salt.current = unb64(blob.salt); iter.current = blob.iter;
      setV(v);
    } catch { return false; }
    await afterOpen();
    return true;
  }, [afterOpen]);

  /* ---------- 동기화 ---------- */
  const doSync = useCallback(async () => {
    const cur = vaultRef.current;
    if (!key.current || !cur.sync) return;
    if (syncBusy.current) { syncAgain.current = true; return; }
    syncBusy.current = true;
    setSync((s) => ({ ...s, busy: true, err: '' }));
    try {
      for (let n = 0; ; n++) {
        const { id, token } = vaultRef.current.sync!;
        const r = await remoteGet(id, token);
        let ver = 0;
        if (r.exists) {
          if (r.salt !== b64(salt.current)) throw new Error('서버 금고가 다른 비밀번호로 만들어졌습니다. 동기화를 껐다가 다시 켜세요');
          let remote: VaultData;
          try { remote = normalize(await C.openJson<VaultData>(key.current!, r)); } catch { throw new Error('서버 금고를 열 수 없습니다'); }
          setV(mergeVaults(vaultRef.current, remote)); ver = r.version;
          await saveLocal();
        }
        const b = await sealVault();
        const w = await remotePut(id, token, b as Required<Blob>, ver);
        if (w.ok) { setSync({ busy: false, err: '', last: Date.now() }); break; }
        if (n >= 3) throw new Error('충돌이 계속됩니다. 잠시 후 다시 시도하세요');
      }
      rescheduleAll(vaultRef.current).catch(() => {});
    } catch (e) {
      setSync((s) => ({ ...s, busy: false, err: (e as Error).message }));
    } finally {
      syncBusy.current = false;
      setSync((s) => (s.busy ? { ...s, busy: false } : s));
      if (syncAgain.current) { syncAgain.current = false; void doSync(); }
    }
  }, [saveLocal]);
  const syncNowRef = useRef(doSync);
  syncNowRef.current = doSync;

  const syncSoon = useCallback(() => {
    if (!vaultRef.current.sync) return;
    if (syncTimer.current) clearTimeout(syncTimer.current);
    syncTimer.current = setTimeout(() => void syncNowRef.current(), 1500);
  }, []);

  const mutate = useCallback(async (fn: (v: VaultData) => VaultData) => {
    if (!key.current) return;
    setV(fn(vaultRef.current));
    touch();
    await saveLocal();
    rescheduleAll(vaultRef.current).catch(() => {});
    syncSoon();
  }, [saveLocal, syncSoon, touch]);

  const importFromServer = useCallback(async (name: string, pw: string) => {
    if (!name.trim()) throw new Error('동기화 이름을 입력하세요');
    const creds = await C.syncCreds(name, pw);
    const r = await remoteGet(creds.id, creds.token);
    if (!r.exists) throw new Error('서버에서 금고를 찾지 못했습니다. 이름과 마스터 비밀번호를 확인하세요');
    const k = await C.deriveKey(pw, unb64(r.salt), r.iter);
    let v: VaultData;
    try { v = normalize(await C.openJson<VaultData>(k, r)); } catch { throw new Error('금고를 열 수 없습니다 (마스터 비밀번호 확인)'); }
    key.current = k; salt.current = unb64(r.salt); iter.current = r.iter;
    setV({ ...v, sync: creds });
    await saveLocal();
    await secure.deleteKey();
    await afterOpen();
  }, [saveLocal, afterOpen]);

  const enableSync = useCallback(async (name: string, pw: string) => {
    if (!name.trim()) throw new Error('동기화 이름을 입력하세요');
    const text = (await storage.readVault())!;
    const blob = JSON.parse(text) as Blob;
    try { await C.openJson(await C.deriveKey(pw, unb64(blob.salt), blob.iter), blob); } catch { throw new Error('마스터 비밀번호가 틀렸습니다'); }
    const creds = await C.syncCreds(name, pw);
    const r = await remoteGet(creds.id, creds.token);
    if (r.exists) { // 다른 기기에서 올린 금고가 있으면 합치고 그 금고의 키를 따른다
      const k2 = await C.deriveKey(pw, unb64(r.salt), r.iter);
      let remote: VaultData;
      try { remote = normalize(await C.openJson<VaultData>(k2, r)); } catch { throw new Error('서버 금고를 열 수 없습니다 (마스터 비밀번호 확인)'); }
      setV(mergeVaults(vaultRef.current, remote));
      key.current = k2; salt.current = unb64(r.salt); iter.current = r.iter;
      await secure.deleteKey();
    }
    setV({ ...vaultRef.current, sync: creds });
    await saveLocal();
    await doSync();
    setBioOn(await secure.hasKey());
  }, [saveLocal, doSync]);

  const disableSync = useCallback(async (deleteRemote: boolean) => {
    const s = vaultRef.current.sync;
    if (!s) return;
    if (deleteRemote) await remoteDelete(s.id, s.token);
    const { sync: _drop, ...rest } = vaultRef.current;
    setV(rest as VaultData);
    await saveLocal();
    setSync({ busy: false, err: '', last: 0 });
  }, [saveLocal]);

  /* ---------- 클립보드 ---------- */
  const copy = useCallback(async (text: string) => {
    await Clipboard.setStringAsync(text);
    if (clipTimer.current) clearTimeout(clipTimer.current);
    clipTimer.current = setTimeout(async () => {
      try { if ((await Clipboard.getStringAsync()) === text) await Clipboard.setStringAsync(''); } catch { /* 권한 없음 */ }
    }, CLIP_CLEAR_MS);
    touch();
  }, [touch]);

  /* ---------- 생체인증 ---------- */
  const enableBio = useCallback(async (pw: string) => {
    const blob = JSON.parse((await storage.readVault())!) as Blob;
    const k = await C.deriveKey(pw, unb64(blob.salt), blob.iter);
    try { await C.openJson(k, blob); } catch { throw new Error('마스터 비밀번호가 틀렸습니다'); }
    await secure.setKey(b64(k));
    setBioOn(await secure.hasKey());
  }, []);
  const disableBio = useCallback(async () => { await secure.deleteKey(); setBioOn(false); }, []);

  /* ---------- 백업 ---------- */
  const exportBackup = useCallback(async () => {
    const d = new Date();
    const stamp = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
    await shareFile(`diggy-backup-${stamp}.json`, JSON.stringify(await sealVault()), 'application/json');
  }, []);

  const restoreBackup = useCallback(async (pw: string) => {
    const f = await pickFile('application/json,text/plain,*/*');
    if (!f) return false;
    const blob = JSON.parse(new TextDecoder().decode(f.bytes)) as Blob;
    const k = await C.deriveKey(pw, unb64(blob.salt), blob.iter);
    let v: VaultData;
    try { v = normalize(await C.openJson<VaultData>(k, blob)); } catch { throw new Error('백업을 열 수 없습니다 (비밀번호 확인)'); }
    key.current = k; salt.current = unb64(blob.salt); iter.current = blob.iter;
    setV(v);
    await saveLocal();
    await secure.deleteKey();
    await afterOpen();
    return true;
  }, [saveLocal, afterOpen]);

  /* ---------- 첨부파일 (암호화해서 기기에만 저장, v1은 동기화 안 함) ---------- */
  const addAttachment = useCallback(async (memoId: string) => {
    const f = await pickFile('application/pdf');
    if (!f || !key.current) return false;
    if (f.size > 15 * 1024 * 1024) throw new Error('15MB 이하 파일만 첨부할 수 있습니다');
    const id = newId(C.random);
    await storage.writeAtt(id, await C.sealFile(key.current, f.bytes));
    const att: Attachment = { id, name: f.name, size: f.size, mime: f.mime || 'application/pdf' };
    await mutate((v) => ({
      ...v,
      memos: v.memos.map((m) => (m.id === memoId ? { ...m, attachments: [...m.attachments, att], updated: Date.now() } : m)),
    }));
    return true;
  }, [mutate]);

  const openAttachment = useCallback(async (a: Attachment) => {
    const packed = await storage.readAtt(a.id);
    if (!packed || !key.current) throw new Error('이 기기에 파일이 없습니다 (첨부파일은 아직 동기화되지 않아요)');
    await shareFile(a.name, await C.openFile(key.current, packed), a.mime);
    touch();
  }, [touch]);

  const removeAttachmentFile = useCallback(async (id: string) => { await storage.deleteAtt(id); }, []);

  const eraseAll = useCallback(async () => {
    await secure.deleteKey();
    await storage.wipe();
    key.current = null;
    setV(emptyVault());
    setBioOn(false);
    setStatus('new');
  }, []);

  const value = useMemo<Ctx>(() => ({
    status, vault, sync, bioOn, bioAvailable,
    createVault, importFromServer, unlock, unlockBio, lock, mutate, copy,
    enableBio, disableBio, enableSync, disableSync, syncNow: doSync,
    exportBackup, restoreBackup, addAttachment, openAttachment, removeAttachmentFile, eraseAll, touch,
  }), [status, vault, sync, bioOn, bioAvailable, createVault, importFromServer, unlock, unlockBio, lock, mutate, copy,
    enableBio, disableBio, enableSync, disableSync, doSync, exportBackup, restoreBackup, addAttachment, openAttachment,
    removeAttachmentFile, eraseAll, touch]);

  return <SessionCtx.Provider value={value}>{children}</SessionCtx.Provider>;
}

export type { Item, Memo };
