import { ROTATE_DAYS } from './passwords';
import type { VaultData } from './vault';

const DAY = 864e5;

/** 그 시각이 속한 날의 로컬 자정 */
export const startOfDay = (t: number) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };

/** to 까지 며칠 남았나 (오늘 = 0, 지났으면 음수). 서머타임이 있어도 날짜 기준으로 센다 */
export function dayDiff(from: number, to: number) {
  const a = new Date(startOfDay(from)), b = new Date(startOfDay(to));
  return Math.round((Date.UTC(b.getFullYear(), b.getMonth(), b.getDate()) - Date.UTC(a.getFullYear(), a.getMonth(), a.getDate())) / DAY);
}

export const dLabel = (n: number) => (n === 0 ? 'D-Day' : n > 0 ? `D-${n}` : `D+${-n}`);

export type CalEvent = { key: string; date: number; kind: 'memo' | 'pw'; title: string; sub: string; ref: string };

/** 캘린더에 올릴 일정: 알림이 켜진 메모의 날짜 + 비밀번호 변경 권장일(마지막 변경 + 1년) */
export function collectEvents(v: VaultData): CalEvent[] {
  const out: CalEvent[] = [];
  for (const m of v.memos) {
    if (m.remindAt == null) continue;
    out.push({ key: 'm' + m.id, date: startOfDay(m.remindAt), kind: 'memo', title: m.title || '(제목 없음)', sub: m.pinned ? '메모 알림 · 중요' : '메모 알림', ref: m.id });
  }
  for (const it of v.items) {
    out.push({ key: 'p' + it.id, date: startOfDay(it.changed + ROTATE_DAYS * DAY), kind: 'pw', title: `${it.name} 비밀번호 변경`, sub: '비밀번호 · 1년마다 바꾸기', ref: it.id });
  }
  return out.sort((a, b) => a.date - b.date);
}

/** 해당 월의 달력 칸. 일요일 시작, 앞뒤 빈 칸은 null */
export function monthCells(year: number, month0: number): (number | null)[] {
  const first = new Date(year, month0, 1).getDay();
  const days = new Date(year, month0 + 1, 0).getDate();
  const cells: (number | null)[] = Array(first).fill(null);
  for (let d = 1; d <= days; d++) cells.push(d);
  while (cells.length % 7) cells.push(null);
  return cells;
}

/** 메모 알림을 울릴 시각들: (그날 - N일) 오전 9시. 이미 지난 시각은 제외 */
export function reminderTimes(remindAt: number, remindDays: number[], now: number, hour = 9): number[] {
  const base = new Date(startOfDay(remindAt));
  const out: number[] = [];
  for (const d of remindDays) {
    const t = new Date(base.getFullYear(), base.getMonth(), base.getDate() - d, hour, 0, 0, 0).getTime();
    if (t > now) out.push(t);
  }
  return out.sort((a, b) => a - b);
}
