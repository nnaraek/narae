import { useLocalSearchParams, useRouter } from 'expo-router';
import { now as nowMs } from '@/lib/clock';
import React, { useEffect, useState } from 'react';
import { Alert, View } from 'react-native';
import { Button, Card, Chip, Field, Row, Screen, SwitchRow, T } from '@/components/ui';
import { dayDiff, dLabel, startOfDay } from '@/lib/calendar';
import { secure } from '@/lib/secure';
import { DEFAULT_REMIND_DAYS, newId } from '@/lib/vault';
import { crypto, useSession } from '@/state/session';
import { ensurePermission } from '@/lib/notify';

const pad = (n: number) => String(n).padStart(2, '0');
const toStr = (t?: number) => { if (t == null) return ''; const d = new Date(t); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const parseDate = (s: string) => { const m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s.trim()); if (!m) return null; const d = new Date(+m[1], +m[2] - 1, +m[3]); return d.getMonth() === +m[2] - 1 ? d.getTime() : null; };

export default function MemoEdit() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { vault, mutate, addAttachment, openAttachment, removeAttachmentFile, bioAvailable } = useSession();
  const router = useRouter();
  const existing = vault.memos.find((m) => m.id === id);
  const [memoId] = useState(() => existing?.id ?? newId(crypto.random));
  const [gate, setGate] = useState(!!existing?.locked);
  const [title, setTitle] = useState(existing?.title ?? '');
  const [body, setBody] = useState(existing?.body ?? '');
  const [pinned, setPinned] = useState(existing?.pinned ?? false);
  const [locked, setLocked] = useState(existing?.locked ?? false);
  const [date, setDate] = useState(toStr(existing?.remindAt));
  const [days, setDays] = useState<number[]>(existing?.remindDays ?? DEFAULT_REMIND_DAYS);
  const [err, setErr] = useState('');

  // 잠긴 메모는 열 때 기기 인증(지문/Face ID/화면 잠금)을 거친다. 인증을 지원하지 않는 기기에서는 금고가 열려 있는 것으로 갈음
  useEffect(() => {
    if (!gate) return;
    (async () => {
      if (!(await secure.available()) || (await secure.authenticate('잠긴 메모 열기'))) setGate(false);
      else router.back();
    })();
  }, [gate, router]);

  const att = (vault.memos.find((m) => m.id === memoId) ?? existing)?.attachments ?? [];
  const when = parseDate(date);

  const save = async (stay = false) => {
    if (!title.trim() && !body.trim()) return setErr('제목이나 내용을 적어 주세요');
    if (date.trim() && when == null) return setErr('날짜는 2027-03-15 처럼 적어 주세요');
    const now = nowMs();
    if (when != null) await ensurePermission();
    await mutate((v) => {
      const cur = v.memos.find((m) => m.id === memoId);
      const next = { id: memoId, title: title.trim(), body, pinned, locked, remindAt: when ?? undefined, remindDays: days, attachments: cur?.attachments ?? [], created: cur?.created ?? now, updated: now };
      return { ...v, memos: cur ? v.memos.map((m) => (m.id === memoId ? next : m)) : [...v.memos, next] };
    });
    if (!stay) router.back();
  };

  const remove = () => Alert.alert('삭제', '이 메모를 삭제할까요? 첨부파일도 함께 지워져요.', [
    { text: '취소', style: 'cancel' },
    { text: '삭제', style: 'destructive', onPress: async () => {
      for (const a of att) await removeAttachmentFile(a.id);
      await mutate((v) => ({ ...v, memos: v.memos.filter((m) => m.id !== memoId), deleted: { ...v.deleted, [memoId]: Date.now() } }));
      router.back();
    } },
  ]);

  const addPdf = async () => {
    try {
      await save(true);
      await addAttachment(memoId);
    } catch (e) { setErr((e as Error).message); }
  };

  if (gate) return <Screen><T color="muted">잠긴 메모입니다…</T></Screen>;

  return (
    <Screen>
      <T size={22} bold>{existing ? '메모 수정' : '새 메모'}</T>
      <Field label="제목" value={title} onChangeText={setTitle} placeholder="예: 자동차 등록(Rego) 만료" autoCapitalize="sentences" />
      <Field label="내용" value={body} onChangeText={setBody} multiline autoCapitalize="sentences" placeholder="번호, 메모, 연락처 등" />
      <Card>
        <SwitchRow label="중요 고정" sub="목록 맨 위에 둡니다" value={pinned} onValueChange={setPinned} />
        <SwitchRow label="잠금" sub={bioAvailable ? '열 때 지문/Face ID 확인' : '이 기기는 생체인증을 쓸 수 없어요'} value={locked} onValueChange={setLocked} />
      </Card>
      <Card>
        <Field label="알림 날짜 (만료일 등)" value={date} onChangeText={setDate} placeholder="2027-03-15" keyboardType="numbers-and-punctuation" />
        {when != null && <T size={13} color="accent">{dLabel(dayDiff(startOfDay(nowMs()), when))} · 아침 9시에 알려 드려요</T>}
        <T size={12} color="muted">며칠 전에 알릴까요?</T>
        <Row style={{ flexWrap: 'wrap' }}>
          {[90, 30, 14, 7, 1, 0].map((d) => (
            <Chip key={d} label={d === 0 ? '당일' : `${d}일 전`} on={days.includes(d)} onPress={() => setDays((x) => (x.includes(d) ? x.filter((y) => y !== d) : [...x, d].sort((a, b) => b - a)))} />
          ))}
        </Row>
      </Card>
      <Card>
        <T bold>첨부 파일 (PDF)</T>
        <T size={12} color="muted">암호화되어 이 기기에만 저장돼요. 다른 기기로는 동기화되지 않아요.</T>
        {att.map((a) => (
          <Row key={a.id} style={{ justifyContent: 'space-between' }}>
            <T numberOfLines={1} style={{ flex: 1 }}>📄 {a.name}</T>
            <Button small kind="ghost" label="열기" onPress={() => openAttachment(a).catch((e) => setErr((e as Error).message))} />
            <Button small kind="danger" label="삭제" onPress={async () => {
              await removeAttachmentFile(a.id);
              await mutate((v) => ({ ...v, memos: v.memos.map((m) => (m.id === memoId ? { ...m, attachments: m.attachments.filter((x) => x.id !== a.id), updated: nowMs() } : m)) }));
            }} />
          </Row>
        ))}
        <Button kind="ghost" label="＋ PDF 파일 추가" onPress={addPdf} />
      </Card>
      {err ? <T color="bad">{err}</T> : null}
      <Row>
        <View style={{ flex: 1 }}><Button label="저장" onPress={() => save()} testID="save-memo" /></View>
        <View style={{ flex: 1 }}><Button kind="ghost" label="취소" onPress={() => router.back()} /></View>
      </Row>
      {existing && <Button kind="danger" label="삭제" onPress={remove} />}
    </Screen>
  );
}
