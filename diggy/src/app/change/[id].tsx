import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useState } from 'react';
import { Linking } from 'react-native';
import { Button, Card, Row, Screen, T } from '@/components/ui';
import { changeUrl, genPassword } from '@/lib/passwords';
import { crypto, useSession } from '@/state/session';

export default function Change() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { vault, mutate, copy } = useSession();
  const router = useRouter();
  const it = vault.items.find((i) => i.id === id);
  const [pw, setPw] = useState(() => it?.pending ?? genPassword(crypto.random));
  const [step, setStep] = useState(it?.pending ? 2 : 1);
  const [msg, setMsg] = useState('');
  if (!it) return <Screen><T>항목을 찾을 수 없어요</T><Button label="닫기" onPress={() => router.back()} /></Screen>;
  const url = changeUrl(it);

  const open = async () => {
    // 새 비밀번호를 먼저 보관해 두면, 사이트에서 바꾸다 앱이 닫혀도 잃지 않는다
    await mutate((v) => ({ ...v, items: v.items.map((x) => (x.id === it.id ? { ...x, pending: pw, updated: Date.now() } : x)) }));
    await copy(pw);
    setStep(2);
    if (url) { try { await Linking.openURL(url); } catch { setMsg('페이지를 열 수 없어요. 직접 접속해 주세요.'); } }
    else setMsg('변경 페이지 주소가 없어요. 항목 수정에서 추가하면 바로 열 수 있어요.');
  };
  const done = async () => {
    await mutate((v) => ({ ...v, items: v.items.map((x) => (x.id !== it.id ? x : {
      ...x, password: pw, changed: Date.now(), updated: Date.now(), prev: { password: x.password, at: x.changed }, pending: undefined,
    })) }));
    router.back();
  };
  const cancel = async () => {
    await mutate((v) => ({ ...v, items: v.items.map((x) => (x.id === it.id ? { ...x, pending: undefined, updated: Date.now() } : x)) }));
    router.back();
  };

  return (
    <Screen>
      <T size={22} bold>{it.name} 비밀번호 바꾸기</T>
      <T color="muted">① 새 비밀번호 만들기 → ② 사이트에서 붙여넣기 → ③ 완료 표시</T>
      <Card>
        <T size={12} color="muted">새 비밀번호</T>
        <T size={18} style={{ fontFamily: 'monospace' }} bold>{pw}</T>
        {step === 1 && <Button small kind="ghost" label="다시 만들기" onPress={() => setPw(genPassword(crypto.random))} />}
      </Card>
      {step === 1 ? (
        <Button label={url ? '복사하고 변경 페이지 열기' : '복사하기'} onPress={open} testID="open-change" />
      ) : (
        <>
          <T color="muted">사이트에서 새 비밀번호를 붙여넣고 저장한 뒤 아래를 눌러 주세요. (복사한 비밀번호는 30초 뒤 클립보드에서 지워져요)</T>
          <Button kind="ghost" label="다시 복사" onPress={() => copy(pw)} />
          <Button label="사이트에서 변경 완료" onPress={done} testID="done-change" />
        </>
      )}
      {msg ? <T color="warn">{msg}</T> : null}
      <Row>
        <Button kind="ghost" label="나중에" onPress={() => router.back()} />
        <Button kind="danger" label="취소" onPress={cancel} />
      </Row>
    </Screen>
  );
}
