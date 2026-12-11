import React, { useEffect, useState } from 'react';
import { Alert, View } from 'react-native';
import { Button, Field, Mole, Screen, T } from '@/components/ui';
import { useSession } from '@/state/session';

export default function LockScreen() {
  const { status, unlock, unlockBio, createVault, importFromServer, bioOn, eraseAll } = useSession();
  const isNew = status === 'new';
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [name, setName] = useState('');
  const [mode, setMode] = useState<'main' | 'import'>('main');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => { if (!isNew && bioOn) void unlockBio(); }, [isNew, bioOn, unlockBio]);

  const run = async (fn: () => Promise<void>) => {
    setMsg(''); setBusy(true);
    try { await fn(); } catch (e) { setMsg((e as Error).message); } finally { setBusy(false); }
  };

  const submit = () => run(async () => {
    if (mode === 'import') { await importFromServer(name, pw); return; }
    if (isNew) {
      if (pw.length < 8) throw new Error('마스터 비밀번호는 8자 이상으로 정하세요');
      if (pw !== pw2) throw new Error('비밀번호 확인이 일치하지 않습니다');
      await createVault(pw);
    } else if (!(await unlock(pw))) throw new Error('비밀번호가 틀렸습니다');
  });

  return (
    <Screen>
      <View style={{ alignItems: 'center', gap: 10, marginTop: 40, marginBottom: 12 }}>
        <Mole size={88} />
        <T size={28} bold>Diggy</T>
        <T color="muted" style={{ textAlign: 'center' }}>
          {mode === 'import' ? '다른 기기의 금고를 불러옵니다' : isNew ? '마스터 비밀번호 하나만 기억하세요.\n나머지는 Diggy가 파고 지켜요.' : '금고가 잠겨 있어요'}
        </T>
      </View>
      {mode === 'import' && <Field label="동기화 이름" value={name} onChangeText={setName} placeholder="예: sunny-fox" testID="sync-name" />}
      <Field label="마스터 비밀번호" value={pw} onChangeText={setPw} secureTextEntry onSubmitEditing={submit} testID="pw" />
      {isNew && mode === 'main' && <Field label="비밀번호 확인" value={pw2} onChangeText={setPw2} secureTextEntry onSubmitEditing={submit} testID="pw2" />}
      {isNew && mode === 'main' && <T size={12} color="warn">마스터 비밀번호를 잊으면 복구할 수 없어요. 서버에도 저장되지 않습니다.</T>}
      {msg ? <T color="bad">{msg}</T> : null}
      <Button testID="submit" label={mode === 'import' ? '불러오기' : isNew ? '금고 만들기' : '잠금 해제'} onPress={submit} disabled={busy || !pw} />
      {!isNew && bioOn && mode === 'main' && <Button label="지문 / Face ID로 열기" kind="ghost" onPress={() => run(async () => { if (!(await unlockBio())) throw new Error('생체인증에 실패했습니다'); })} />}
      {(isNew || mode === 'import') && (
        <Button kind="ghost" label={mode === 'import' ? '← 돌아가기' : '이미 쓰던 금고가 있어요 (다른 기기에서 불러오기)'} onPress={() => { setMode(mode === 'import' ? 'main' : 'import'); setMsg(''); }} />
      )}
      {!isNew && <Button kind="danger" small label="이 기기의 금고 지우기" onPress={() => Alert.alert('금고 지우기', '이 기기의 모든 데이터가 삭제됩니다. 동기화한 금고는 서버에서 다시 불러올 수 있어요.', [{ text: '취소', style: 'cancel' }, { text: '지우기', style: 'destructive', onPress: () => void eraseAll() }])} />}
    </Screen>
  );
}
