import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useState } from 'react';
import { Alert, ScrollView, View } from 'react-native';
import { Button, Chip, Field, Row, Screen, T } from '@/components/ui';
import { genPassword, PRESETS } from '@/lib/passwords';
import { newId } from '@/lib/vault';
import { crypto, useSession } from '@/state/session';

export default function ItemEdit() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { vault, mutate } = useSession();
  const router = useRouter();
  const existing = vault.items.find((i) => i.id === id);
  const [name, setName] = useState(existing?.name ?? '');
  const [user, setUser] = useState(existing?.user ?? '');
  const [url, setUrl] = useState(existing?.url ?? '');
  const [pw, setPw] = useState(existing?.password ?? '');
  const [err, setErr] = useState('');

  const save = async () => {
    if (!name.trim()) return setErr('서비스 이름을 입력하세요');
    const now = Date.now();
    await mutate((v) => {
      if (existing) {
        return { ...v, items: v.items.map((i) => (i.id !== existing.id ? i : {
          ...i, name: name.trim(), user: user.trim(), url: url.trim(), password: pw, updated: now,
          ...(pw !== i.password ? { changed: now, prev: { password: i.password, at: i.changed } } : {}),
        })) };
      }
      return { ...v, items: [...v.items, { id: newId(crypto.random), name: name.trim(), user: user.trim(), url: url.trim(), password: pw, changed: now, updated: now }] };
    });
    router.back();
  };

  const remove = () => Alert.alert('삭제', `${existing?.name} 항목을 삭제할까요?`, [
    { text: '취소', style: 'cancel' },
    { text: '삭제', style: 'destructive', onPress: async () => {
      await mutate((v) => ({ ...v, items: v.items.filter((i) => i.id !== existing!.id), deleted: { ...v.deleted, [existing!.id]: Date.now() } }));
      router.back();
    } },
  ]);

  return (
    <Screen>
      <T size={22} bold>{existing ? '항목 수정' : '비밀번호 추가'}</T>
      {!existing && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
          {PRESETS.map(([n, u]) => <Chip key={n} label={n} on={name === n} onPress={() => { setName(n); setUrl(u); }} />)}
        </ScrollView>
      )}
      <Field label="서비스 이름" value={name} onChangeText={setName} placeholder="예: Commonwealth Bank" />
      <Field label="이메일 / 아이디" value={user} onChangeText={setUser} keyboardType="email-address" />
      <Field label="비밀번호 변경 페이지 (선택)" value={url} onChangeText={setUrl} placeholder="example.com.au" keyboardType="url" />
      <Field label="비밀번호" value={pw} onChangeText={setPw} secureTextEntry={false} />
      <Button kind="ghost" small label="강력한 비밀번호 만들기" onPress={() => setPw(genPassword(crypto.random))} />
      {err ? <T color="bad">{err}</T> : null}
      <Row>
        <View2><Button label="저장" onPress={save} /></View2>
        <View2><Button kind="ghost" label="취소" onPress={() => router.back()} /></View2>
      </Row>
      {existing && <Button kind="danger" label="삭제" onPress={remove} />}
    </Screen>
  );
}

function View2({ children }: { children: React.ReactNode }) {
  return <View style={{ flex: 1 }}>{children}</View>;
}
