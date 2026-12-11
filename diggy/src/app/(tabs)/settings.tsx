import React, { useState } from 'react';
import { Alert, View } from 'react-native';
import { Button, Card, Field, Screen, SwitchRow, T } from '@/components/ui';
import { CLIP_CLEAR_MS, GRACE_MS, IDLE_MS, useSession } from '@/state/session';

export default function Settings() {
  const s = useSession();
  const [pw, setPw] = useState('');
  const [name, setName] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  const run = async (label: string, fn: () => Promise<unknown>) => {
    setBusy(true); setMsg('');
    try { await fn(); setMsg(label + ' 완료'); setPw(''); } catch (e) { setMsg((e as Error).message); } finally { setBusy(false); }
  };

  return (
    <Screen>
      <T size={24} bold>설정</T>
      <Card>
        <T bold>이 작업에는 마스터 비밀번호가 필요해요</T>
        <Field label="마스터 비밀번호" value={pw} onChangeText={setPw} secureTextEntry />
      </Card>
      <Card>
        <SwitchRow label="생체인증 잠금 해제" sub={s.bioAvailable ? '지문/Face ID로 열기' : '이 기기에서 사용할 수 없어요'} value={s.bioOn}
          onValueChange={(on) => { if (!s.bioAvailable) return; void run('생체인증', () => (on ? s.enableBio(pw) : s.disableBio())); }} />
      </Card>
      <Card>
        <T bold>동기화 (끝단 암호화)</T>
        {s.vault.sync ? (
          <>
            <T color="muted" size={13}>동기화 이름: {s.vault.sync.name}{'\n'}{s.sync.err ? '⚠ ' + s.sync.err : s.sync.last ? '마지막 동기화 ' + new Date(s.sync.last).toLocaleTimeString() : ''}</T>
            <Button kind="ghost" label="지금 동기화" onPress={() => run('동기화', s.syncNow)} disabled={busy} />
            <Button kind="ghost" label="동기화 끄기 (서버 데이터 유지)" onPress={() => run('동기화 끄기', () => s.disableSync(false))} />
            <Button kind="danger" label="동기화 끄고 서버 데이터 삭제" onPress={() => Alert.alert('서버 데이터 삭제', '서버의 암호화된 금고가 지워집니다. 이 기기의 데이터는 그대로예요.', [
              { text: '취소', style: 'cancel' }, { text: '삭제', style: 'destructive', onPress: () => void run('서버 삭제', () => s.disableSync(true)) }])} />
          </>
        ) : (
          <>
            <T color="muted" size={13}>서버에는 암호문만 저장되어 운영자도 내용을 볼 수 없어요. 다른 기기에서 같은 이름 + 마스터 비밀번호로 불러옵니다.</T>
            <Field label="동기화 이름" value={name} onChangeText={setName} placeholder="예: sunny-fox" />
            <Button label="동기화 켜기" onPress={() => run('동기화 켜기', () => s.enableSync(name, pw))} disabled={busy || !pw || !name} />
          </>
        )}
      </Card>
      <Card>
        <T bold>백업</T>
        <T size={13} color="muted">암호화된 파일로 내보냅니다. 복원할 때도 마스터 비밀번호가 필요해요.</T>
        <Button kind="ghost" label="백업 내보내기" onPress={() => run('백업', s.exportBackup)} />
        <Button kind="ghost" label="백업에서 복원 (현재 금고를 덮어씀)" onPress={() => run('복원', () => s.restoreBackup(pw))} disabled={!pw} />
      </Card>
      <Card>
        <T bold>보안</T>
        <T size={13} color="muted">자동 잠금: 조작 없이 {IDLE_MS / 60000}분 · 앱을 떠나 {GRACE_MS / 1000}초 후{'\n'}복사한 비밀번호는 {CLIP_CLEAR_MS / 1000}초 뒤 클립보드에서 지움</T>
      </Card>
      {msg ? <T color={msg.endsWith('완료') ? 'ok' : 'bad'}>{msg}</T> : null}
      <View style={{ gap: 8 }}>
        <Button label="지금 잠그기" onPress={s.lock} testID="lock" />
      </View>
    </Screen>
  );
}
