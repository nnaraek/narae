import type { Item } from './vault';

const DAY = 864e5;

/** 비밀번호 생성: 소문자/대문자/숫자/기호를 모두 포함하고, 균등 추출(거절 샘플링)로 편향을 없앤다 */
export function genPassword(rand: (n: number) => Uint8Array, len = 20): string {
  const sets = ['abcdefghijkmnopqrstuvwxyz', 'ABCDEFGHJKLMNPQRSTUVWXYZ', '23456789', '!@#$%^&*-_=+?'];
  const all = sets.join('');
  const pick = (n: number) => {
    const lim = 256 - (256 % n);
    for (;;) { const x = rand(1)[0]; if (x < lim) return x % n; }
  };
  const out = sets.map((s) => s[pick(s.length)]);
  while (out.length < len) out.push(all[pick(all.length)]);
  for (let i = out.length - 1; i > 0; i--) { const j = pick(i + 1); [out[i], out[j]] = [out[j], out[i]]; }
  return out.join('');
}

/** 서비스의 비밀번호 변경 페이지. 도메인만 있으면 표준 경로(/.well-known/change-password)로 보낸다 */
export function changeUrl(it: Pick<Item, 'url'>): string | null {
  let u = (it.url || '').trim();
  if (!u) return null;
  if (!/^https?:\/\//i.test(u)) u = 'https://' + u;
  try {
    const x = new URL(u);
    if (x.protocol !== 'https:') return null;
    if (x.pathname === '/' && !x.search) x.pathname = '/.well-known/change-password';
    return x.href;
  } catch { return null; }
}

export type Level = 'ok' | 'warn' | 'bad';
export function ageInfo(changed: number, now = Date.now()): { days: number; level: Level; label: string } {
  const days = Math.max(0, Math.floor((now - changed) / DAY));
  const level: Level = days < 90 ? 'ok' : days < 365 ? 'warn' : 'bad';
  const label = days === 0 ? '오늘 변경' : days < 60 ? `${days}일 전` : days < 730 ? `${Math.floor(days / 30)}개월 전` : `${Math.floor(days / 365)}년 전`;
  return { days, level, label };
}

export const ROTATE_DAYS = 365;

export const PRESETS: [string, string][] = [
  ['Gmail / Google', 'myaccount.google.com/signinoptions/password'],
  ['Apple ID', 'appleid.apple.com'],
  ['Microsoft', 'account.live.com/password/change'],
  ['myGov', 'my.gov.au'],
  ['Commonwealth Bank', 'commbank.com.au'],
  ['Westpac', 'westpac.com.au'],
  ['ANZ', 'anz.com.au'],
  ['NAB', 'nab.com.au'],
  ['Telstra', 'telstra.com.au'],
  ['Optus', 'optus.com.au'],
  ['Woolworths', 'woolworths.com.au'],
  ['Coles', 'coles.com.au'],
  ['Medibank', 'medibank.com.au'],
  ['Netflix', 'netflix.com'],
  ['Amazon AU', 'amazon.com.au'],
];
