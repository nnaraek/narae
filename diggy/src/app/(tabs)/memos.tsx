import { useRouter } from 'expo-router';
import { now as nowMs } from '@/lib/clock';
import React, { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { Badge, Button, Card, Chip, Row, Screen, T } from '@/components/ui';
import { dayDiff, dLabel } from '@/lib/calendar';
import { useSession } from '@/state/session';
import type { Memo } from '@/lib/vault';

type F = 'all' | 'pinned' | 'locked' | 'remind';

export default function Memos() {
  const { vault } = useSession();
  const router = useRouter();
  const [f, setF] = useState<F>('all');
  const list = useMemo(() => {
    const ok = (m: Memo) => f === 'all' || (f === 'pinned' && m.pinned) || (f === 'locked' && m.locked) || (f === 'remind' && m.remindAt != null);
    return vault.memos.filter(ok).sort((a, b) => Number(b.pinned) - Number(a.pinned) || (a.remindAt ?? Infinity) - (b.remindAt ?? Infinity) || b.updated - a.updated);
  }, [vault.memos, f]);

  return (
    <Screen>
      <Row style={{ justifyContent: 'space-between' }}>
        <View><T size={24} bold>메모</T><T size={12} color="muted">절대 잊으면 안 되는 것</T></View>
        <Button small label="＋ 새 메모" onPress={() => router.push('/memo/new')} testID="add-memo" />
      </Row>
      <Row style={{ flexWrap: 'wrap' }}>
        {([['all', '전체'], ['pinned', '중요'], ['locked', '잠금'], ['remind', '알림']] as [F, string][]).map(([k, l]) => <Chip key={k} label={l} on={f === k} onPress={() => setF(k)} />)}
      </Row>
      {list.length === 0 && <T color="muted" style={{ textAlign: 'center', marginTop: 40 }}>자동차 등록, 비자 만료일, 보험…{'\n'}잊으면 곤란한 것을 적어 두세요.</T>}
      {list.map((m) => {
        const n = m.remindAt != null ? dayDiff(nowMs(), m.remindAt) : null;
        return (
          <Pressable key={m.id} onPress={() => router.push({ pathname: '/memo/[id]', params: { id: m.id } })}>
            <Card>
              <Row style={{ justifyContent: 'space-between' }}>
                <T bold size={17} style={{ flex: 1 }}>{m.pinned ? '📌 ' : ''}{m.locked ? '🔒 ' : ''}{m.title || '(제목 없음)'}</T>
                {n != null && <Badge label={dLabel(n)} tone={n <= 7 ? 'bad' : n <= 30 ? 'warn' : 'accent'} />}
              </Row>
              {m.locked ? <T color="muted" size={13}>잠긴 메모 — 열 때 인증이 필요해요</T> : m.body ? <T color="muted" size={13} numberOfLines={2}>{m.body}</T> : null}
              {m.attachments.length > 0 && <T size={12} color="muted">📎 PDF {m.attachments.length}개</T>}
            </Card>
          </Pressable>
        );
      })}
    </Screen>
  );
}
