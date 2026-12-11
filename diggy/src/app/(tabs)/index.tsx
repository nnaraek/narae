import { useRouter } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { Badge, Button, Card, Field, Row, Screen, T } from '@/components/ui';
import { ageInfo, ROTATE_DAYS } from '@/lib/passwords';
import { useSession } from '@/state/session';
import { useTheme } from '@/theme';

export default function Passwords() {
  const { vault, copy, sync } = useSession();
  const router = useRouter();
  const t = useTheme();
  const [q, setQ] = useState('');
  const [shown, setShown] = useState<Record<string, boolean>>({});
  const [copied, setCopied] = useState('');

  const list = useMemo(() => {
    const k = q.trim().toLowerCase();
    return [...vault.items]
      .filter((i) => !k || i.name.toLowerCase().includes(k) || i.user.toLowerCase().includes(k))
      .sort((a, b) => a.changed - b.changed);
  }, [vault.items, q]);
  const old = vault.items.filter((i) => ageInfo(i.changed).days >= ROTATE_DAYS).length;

  return (
    <Screen>
      <Row style={{ justifyContent: 'space-between' }}>
        <T size={24} bold>비밀번호</T>
        <Row>
          {vault.sync ? <T size={12} color={sync.err ? 'bad' : 'muted'}>{sync.busy ? '☁ …' : sync.err ? '⚠ 동기화' : '☁ ✓'}</T> : null}
          <Button small label="＋ 추가" onPress={() => router.push('/item/new')} testID="add-item" />
        </Row>
      </Row>
      {old > 0 && (
        <Card style={{ borderColor: t.bad }}><T color="bad" bold>1년 넘게 안 바꾼 비밀번호가 {old}개 있어요</T></Card>
      )}
      {vault.items.length > 3 && <Field label="검색" value={q} onChangeText={setQ} placeholder="서비스 이름 또는 이메일" />}
      {list.length === 0 && <T color="muted" style={{ textAlign: 'center', marginTop: 40 }}>아직 저장된 비밀번호가 없어요.{'\n'}＋ 추가로 시작해 보세요.</T>}
      {list.map((it) => {
        const a = ageInfo(it.changed);
        const open = !!shown[it.id];
        return (
          <Card key={it.id}>
            <Pressable onPress={() => router.push({ pathname: '/item/[id]', params: { id: it.id } })}>
              <Row style={{ justifyContent: 'space-between' }}>
                <View style={{ flex: 1 }}>
                  <T bold size={17}>{it.name}</T>
                  <T size={13} color="muted" numberOfLines={1}>{it.user}</T>
                </View>
                <Badge label={a.label} tone={a.level} />
              </Row>
            </Pressable>
            <T style={{ fontFamily: 'monospace', letterSpacing: 1 }}>{open ? it.password : '••••••••••••'}</T>
            <Row>
              <View style={{ flex: 1 }}><Button small kind="primary" label={copied === it.id ? '복사됨 ✓' : '복사'} onPress={async () => { await copy(it.password); setCopied(it.id); setTimeout(() => setCopied(''), 2000); }} /></View>
              <View style={{ flex: 1 }}><Button small kind="ghost" label={open ? '숨기기' : '보기'} onPress={() => setShown((s) => ({ ...s, [it.id]: !s[it.id] }))} /></View>
              <View style={{ flex: 1 }}><Button small kind="ghost" label="변경" onPress={() => router.push({ pathname: '/change/[id]', params: { id: it.id } })} /></View>
            </Row>
          </Card>
        );
      })}
    </Screen>
  );
}
