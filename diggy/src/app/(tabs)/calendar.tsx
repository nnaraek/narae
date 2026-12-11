import { useRouter } from 'expo-router';
import { now as nowMs } from '@/lib/clock';
import React, { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { Badge, Button, Card, Row, Screen, T } from '@/components/ui';
import { collectEvents, dayDiff, dLabel, monthCells, startOfDay } from '@/lib/calendar';
import { useSession } from '@/state/session';
import { useTheme } from '@/theme';

const DOW = ['일', '월', '화', '수', '목', '금', '토'];

export default function CalendarTab() {
  const { vault } = useSession();
  const router = useRouter();
  const t = useTheme();
  const now = new Date();
  const [ym, setYm] = useState({ y: now.getFullYear(), m: now.getMonth() });
  const events = useMemo(() => collectEvents(vault), [vault]);
  const today = startOfDay(nowMs());
  const cells = monthCells(ym.y, ym.m);
  const byDay = useMemo(() => {
    const map: Record<number, { memo: boolean; pw: boolean }> = {};
    for (const e of events) {
      const d = new Date(e.date);
      if (d.getFullYear() === ym.y && d.getMonth() === ym.m) {
        const x = (map[d.getDate()] ??= { memo: false, pw: false });
        if (e.kind === 'memo') x.memo = true; else x.pw = true;
      }
    }
    return map;
  }, [events, ym]);
  const move = (n: number) => setYm((c) => { const d = new Date(c.y, c.m + n, 1); return { y: d.getFullYear(), m: d.getMonth() }; });
  const upcoming = events.filter((e) => e.date >= today - 30 * 86400000).slice(0, 30);

  return (
    <Screen>
      <Row style={{ justifyContent: 'space-between' }}>
        <T size={24} bold>캘린더</T>
        <Row><Button small kind="ghost" label="‹" onPress={() => move(-1)} /><T bold>{ym.y}년 {ym.m + 1}월</T><Button small kind="ghost" label="›" onPress={() => move(1)} /></Row>
      </Row>
      <Card>
        <Row>{DOW.map((d) => <View key={d} style={{ flex: 1, alignItems: 'center' }}><T size={12} color="muted">{d}</T></View>)}</Row>
        {Array.from({ length: cells.length / 7 }, (_, w) => (
          <Row key={w}>
            {cells.slice(w * 7, w * 7 + 7).map((c, i) => {
              const isToday = c != null && startOfDay(new Date(ym.y, ym.m, c).getTime()) === today;
              const ev = c != null ? byDay[c] : undefined;
              return (
                <View key={i} style={{ flex: 1, alignItems: 'center', paddingVertical: 4 }}>
                  <View style={{ width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: isToday ? t.accent : 'transparent' }}>
                    <T size={14} color={isToday ? 'onAccent' : undefined} bold={isToday}>{c ?? ''}</T>
                  </View>
                  <Row style={{ height: 6, gap: 2 }}>
                    {ev?.memo && <View style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: t.accent }} />}
                    {ev?.pw && <View style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: t.warn }} />}
                  </Row>
                </View>
              );
            })}
          </Row>
        ))}
        <Row><T size={12} color="accent">● 메모</T><T size={12} color="warn">● 비밀번호 변경</T></Row>
      </Card>
      <T bold>다가오는 일정</T>
      {upcoming.length === 0 && <T color="muted">메모에 알림 날짜를 넣거나 비밀번호를 저장하면 여기에 모여요.</T>}
      {upcoming.map((e) => {
        const n = dayDiff(today, e.date);
        return (
          <Pressable key={e.key} onPress={() => router.push(e.kind === 'memo' ? { pathname: '/memo/[id]', params: { id: e.ref } } : { pathname: '/item/[id]', params: { id: e.ref } })}>
            <Card>
              <Row style={{ justifyContent: 'space-between' }}>
                <View style={{ flex: 1 }}><T bold>{e.title}</T><T size={12} color="muted">{e.sub}</T></View>
                <Badge label={dLabel(n)} tone={n < 0 ? 'bad' : n <= 7 ? 'warn' : e.kind === 'memo' ? 'accent' : 'muted'} />
              </Row>
            </Card>
          </Pressable>
        );
      })}
    </Screen>
  );
}
