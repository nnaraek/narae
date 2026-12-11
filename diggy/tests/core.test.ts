import test from 'node:test';
import assert from 'node:assert/strict';
import nodeCrypto from 'node:crypto';
import { Crypto, ITER, b64, unb64, type Provider } from '../src/lib/cryptoCore';
import { provider as webProvider } from '../src/lib/provider';
import { providerFromNodeCrypto } from '../src/lib/nodeStyleProvider';
import { mergeVaults, normalize, emptyVault, type VaultData, type Item, type Memo } from '../src/lib/vault';
import { genPassword, changeUrl, ageInfo } from '../src/lib/passwords';
import { dayDiff, dLabel, monthCells, reminderTimes, collectEvents, startOfDay } from '../src/lib/calendar';

const nodeProvider = providerFromNodeCrypto(nodeCrypto as never);
const providers: [string, Provider][] = [['WebCrypto', webProvider], ['node-style(앱 네이티브 경로)', nodeProvider]];
const subtle = globalThis.crypto.subtle;
const enc = new TextEncoder(), dec = new TextDecoder();

// ---- 웹 금고(vault/index.html)가 쓰는 방식 그대로 (비교 기준)
async function webDeriveKey(pw: string, salt: Uint8Array, iter: number) {
  const base = await subtle.importKey('raw', enc.encode(pw), 'PBKDF2', false, ['deriveKey']);
  return subtle.deriveKey({ name: 'PBKDF2', salt: salt as BufferSource, iterations: iter, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
async function webSeal(key: CryptoKey, data: unknown) {
  const iv = globalThis.crypto.getRandomValues(new Uint8Array(12));
  const ct = await subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(JSON.stringify(data)));
  return { iv: b64(iv), ct: b64(new Uint8Array(ct)) };
}
async function webOpen(key: CryptoKey, blob: { iv: string; ct: string }) {
  return JSON.parse(dec.decode(await subtle.decrypt({ name: 'AES-GCM', iv: unb64(blob.iv) as BufferSource }, key, unb64(blob.ct) as BufferSource)));
}

test('base64: Buffer 와 동일하고 왕복된다 (길이 0~70)', () => {
  for (let n = 0; n < 70; n++) {
    const u = nodeCrypto.randomBytes(n);
    assert.equal(b64(u), u.toString('base64'));
    assert.deepEqual(Buffer.from(unb64(u.toString('base64'))), u);
  }
});

for (const [label, p] of providers) {
  test(`[${label}] 웹이 만든 암호문을 앱이 열고, 앱이 만든 암호문을 웹이 연다 (600000회)`, async () => {
    const c = new Crypto(p);
    const vault = { items: [{ id: 'a', name: 'Bank', password: 'p@ss-1' }], note: '한글 ✓' };
    const salt = globalThis.crypto.getRandomValues(new Uint8Array(16));
    // 웹 → 앱
    const webKey = await webDeriveKey('master-pw-123', salt, ITER);
    const fromWeb = await webSeal(webKey, vault);
    const appKey = await c.deriveKey('master-pw-123', salt, ITER);
    assert.deepEqual(await c.openJson(appKey, fromWeb), vault);
    // 앱 → 웹
    const fromApp = await c.sealJson(appKey, vault);
    assert.deepEqual(await webOpen(webKey, fromApp), vault);
  });

  test(`[${label}] 변조하면 열리지 않고, 틀린 비밀번호도 열리지 않는다`, async () => {
    const c = new Crypto(p);
    const salt = c.random(16);
    const key = await c.deriveKey('right-password', salt, 1000);
    const blob = await c.sealJson(key, { secret: 1 });
    const bad = unb64(blob.ct); bad[3] ^= 1;
    await assert.rejects(c.openJson(key, { iv: blob.iv, ct: b64(bad) }));
    await assert.rejects(c.openJson(await c.deriveKey('wrong-password', salt, 1000), blob));
  });

  test(`[${label}] 동기화 id/토큰이 웹 금고와 같은 값이다`, async () => {
    const c = new Crypto(p);
    const creds = await c.syncCreds('  Me@Example.com ', 'master-pw-123');
    const base = await subtle.importKey('raw', enc.encode('master-pw-123'), 'PBKDF2', false, ['deriveBits']);
    const bits = new Uint8Array(await subtle.deriveBits({ name: 'PBKDF2', salt: enc.encode('vault-sync-v1:me@example.com'), iterations: ITER, hash: 'SHA-256' }, base, 384));
    const hx = (u: Uint8Array) => [...u].map((x) => x.toString(16).padStart(2, '0')).join('');
    assert.equal(creds.id, hx(bits.slice(0, 16)));
    assert.equal(creds.token, hx(bits.slice(16)));
    assert.equal(creds.name, 'me@example.com');
    assert.equal(creds.id.length, 32);
  });

  test(`[${label}] 첨부파일(2MB) 암복호화 왕복 + 변조 감지`, async () => {
    const c = new Crypto(p);
    const key = c.random(32);
    const data = nodeCrypto.randomBytes(2 * 1024 * 1024);
    const packed = await c.sealFile(key, new Uint8Array(data));
    assert.equal(packed.length, 12 + data.length + 16);
    assert.deepEqual(Buffer.from(await c.openFile(key, packed)), data);
    packed[100] ^= 1;
    await assert.rejects(c.openFile(key, packed));
  });
}

const item = (id: string, name: string, updated: number, extra: Partial<Item> = {}): Item => ({ id, name, user: '', url: '', password: 'x', changed: updated, updated, ...extra });
const memo = (id: string, title: string, updated: number, extra: Partial<Memo> = {}): Memo => ({ id, title, body: '', pinned: false, locked: false, remindDays: [90, 30, 7, 0], attachments: [], created: 1, updated, ...extra });
const V = (items: Item[], memos: Memo[] = [], deleted: Record<string, number> = {}): VaultData => ({ items, memos, deleted });

test('병합: 서로 다른 추가는 합치고, 같은 항목은 최신 수정이 이긴다', () => {
  const a = V([item('1', 'Bank', 100), item('2', 'A-only', 100)], [memo('m1', 'Rego', 100)]);
  const b = V([item('1', 'Bank(새이름)', 200), item('3', 'B-only', 100)], [memo('m2', 'Visa', 100)]);
  const m = mergeVaults(a, b);
  assert.deepEqual(m.items.map((x) => x.name).sort(), ['A-only', 'B-only', 'Bank(새이름)']);
  assert.deepEqual(m.memos.map((x) => x.title).sort(), ['Rego', 'Visa']);
});

test('병합: 삭제는 전파되고, 삭제 뒤에 다시 수정한 항목은 살아난다', () => {
  const a = V([item('1', 'Bank', 100)], [memo('m1', 'Rego', 100)], { '1': 300, m1: 300 });
  const b = V([item('1', 'Bank', 200)], [memo('m1', 'Rego', 200)]);
  const m = mergeVaults(a, b);
  assert.equal(m.items.length, 0); assert.equal(m.memos.length, 0);
  const revived = mergeVaults(a, V([item('1', 'Bank', 400)]));
  assert.equal(revived.items.length, 1);
});

test('병합: sync 정보는 내 것을 유지하고, 웹 금고 형식(memos 없음)도 읽는다', () => {
  const mine = { ...V([item('1', 'x', 1)]), sync: { id: 'i', token: 't', name: 'n' } };
  const legacy = normalize({ items: [item('2', 'web', 1)] } as never);
  assert.deepEqual(legacy.memos, []); assert.deepEqual(legacy.deleted, {});
  assert.deepEqual(mergeVaults(mine, legacy).sync, mine.sync);
  assert.equal(normalize(null).items.length, 0);
});

test('비밀번호 생성: 길이, 4종류 문자 포함, 매번 다름', () => {
  const rand = (n: number) => new Uint8Array(nodeCrypto.randomBytes(n));
  const seen = new Set<string>();
  for (let i = 0; i < 300; i++) {
    const p = genPassword(rand, 20);
    assert.equal(p.length, 20);
    assert.match(p, /[a-z]/); assert.match(p, /[A-Z]/); assert.match(p, /[0-9]/); assert.match(p, /[^A-Za-z0-9]/);
    assert.doesNotMatch(p, /[lIO01]/); // 헷갈리는 문자 제외
    seen.add(p);
  }
  assert.equal(seen.size, 300);
});

test('변경 페이지 주소: 도메인은 표준 경로로, http 와 이상한 값은 거부', () => {
  assert.equal(changeUrl({ url: 'commbank.com.au' }), 'https://commbank.com.au/.well-known/change-password');
  assert.equal(changeUrl({ url: 'https://appleid.apple.com' }), 'https://appleid.apple.com/.well-known/change-password');
  assert.equal(changeUrl({ url: 'myaccount.google.com/signinoptions/password' }), 'https://myaccount.google.com/signinoptions/password');
  assert.equal(changeUrl({ url: 'http://evil.example' }), null);
  assert.equal(changeUrl({ url: '' }), null);
  assert.equal(changeUrl({ url: 'javascript:alert(1)' }), null);
});

test('변경일 표시: 90일/1년 기준 색', () => {
  const now = Date.UTC(2026, 11, 11), day = 864e5;
  assert.deepEqual([ageInfo(now, now).level, ageInfo(now, now).label], ['ok', '오늘 변경']);
  assert.equal(ageInfo(now - 89 * day, now).level, 'ok');
  assert.equal(ageInfo(now - 90 * day, now).level, 'warn');
  assert.equal(ageInfo(now - 150 * day, now).label, '5개월 전');
  assert.equal(ageInfo(now - 365 * day, now).level, 'bad');
  assert.equal(ageInfo(now - 800 * day, now).label, '2년 전');
});

test('캘린더: D-day 계산(시안의 D-93/D-234), 2026년 12월 달력, 알림 시각', () => {
  const today = new Date(2026, 11, 11, 15, 30).getTime();
  assert.equal(dayDiff(today, new Date(2027, 2, 14).getTime()), 93);
  assert.equal(dayDiff(today, new Date(2027, 7, 2).getTime()), 234);
  assert.equal(dayDiff(today, new Date(2026, 11, 11, 1).getTime()), 0);
  assert.equal(dayDiff(today, new Date(2026, 11, 10).getTime()), -1);
  assert.deepEqual([dLabel(0), dLabel(7), dLabel(-3)], ['D-Day', 'D-7', 'D+3']);

  const cells = monthCells(2026, 11); // 2026-12-01 = 화요일
  assert.equal(cells.length, 35); assert.deepEqual(cells.slice(0, 3), [null, null, 1]); assert.equal(cells.filter((c) => c).length, 31);

  const due = new Date(2027, 2, 14, 18, 0).getTime();
  const times = reminderTimes(due, [90, 30, 7, 0], today);
  assert.deepEqual(times.map((t) => { const d = new Date(t); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()} ${d.getHours()}h`; }),
    ['2026-12-14 9h', '2027-2-12 9h', '2027-3-7 9h', '2027-3-14 9h']);
  assert.deepEqual(reminderTimes(due, [90, 30, 7, 0], new Date(2027, 2, 10).getTime()).length, 1); // 지난 알림은 제외
});

test('캘린더 일정: 메모 알림 + 비밀번호 변경 권장일(1년 뒤), 날짜순', () => {
  const day = 864e5, now = new Date(2026, 11, 11).getTime();
  const v = V([item('p1', 'myGov', now - 358 * day, { changed: now - 358 * day })], [memo('m1', '차 등록(Rego) 만료', now, { remindAt: new Date(2027, 2, 14).getTime(), pinned: true }), memo('m2', '메모만', now)]);
  const ev = collectEvents(v);
  assert.deepEqual(ev.map((e) => [e.kind, e.title, dayDiff(now, e.date)]), [['pw', 'myGov 비밀번호 변경', 7], ['memo', '차 등록(Rego) 만료', 93]]);
  assert.equal(startOfDay(now), now);
  assert.deepEqual(emptyVault().memos, []);
});
