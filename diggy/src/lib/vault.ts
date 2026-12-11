// 금고 데이터 모델과 병합 규칙 (웹 금고와 호환: 비밀번호 항목 형식은 그대로, 메모는 새로 추가)

export type Attachment = { id: string; name: string; size: number; mime: string };

export type Memo = {
  id: string;
  title: string;
  body: string;
  pinned: boolean;
  locked: boolean;
  /** 만료일 등 "그날"의 시각(ms). 있으면 캘린더에 표시되고 알림이 예약된다 */
  remindAt?: number;
  /** 며칠 전에 알릴지. 0 = 당일 */
  remindDays: number[];
  attachments: Attachment[];
  created: number;
  updated: number;
};

export type Item = {
  id: string;
  name: string;
  user: string;
  url: string;
  password: string;
  changed: number;
  updated?: number;
  pending?: string;
  prev?: { password: string; at: number };
};

export type SyncCreds = { id: string; token: string; name: string };

export type VaultData = {
  items: Item[];
  memos: Memo[];
  deleted: Record<string, number>;
  sync?: SyncCreds;
};

export const DEFAULT_REMIND_DAYS = [90, 30, 7, 0];

export const emptyVault = (): VaultData => ({ items: [], memos: [], deleted: {} });

/** 예전 형식(웹 금고: memos 없음)을 읽어도 빈 값으로 채워 준다 */
export function normalize(v: Partial<VaultData> | null | undefined): VaultData {
  const out: VaultData = {
    items: v?.items ?? [],
    memos: (v?.memos ?? []).map((m) => ({ ...m, attachments: m.attachments ?? [], remindDays: m.remindDays ?? [...DEFAULT_REMIND_DAYS] })),
    deleted: v?.deleted ?? {},
  };
  if (v?.sync) out.sync = v.sync;
  return out;
}

type Stamped = { id: string; updated?: number; changed?: number; created?: number };
export const stamp = (x: Stamped) => x.updated || x.changed || x.created || 0;

function mergeById<T extends Stamped>(a: T[], b: T[], del: Record<string, number>): T[] {
  const best = new Map<string, T>();
  for (const it of [...a, ...b]) {
    const cur = best.get(it.id);
    if (!cur || stamp(it) > stamp(cur)) best.set(it.id, it);
  }
  return [...best.values()].filter((it) => !(del[it.id] >= stamp(it)));
}

/** 항목별로 가장 최근에 수정된 쪽을 남기고, 삭제는 묘비(tombstone)로 전파한다. sync 정보는 a(내 것)를 유지 */
export function mergeVaults(a: VaultData, b: VaultData): VaultData {
  const del = { ...a.deleted };
  for (const [id, t] of Object.entries(b.deleted ?? {})) del[id] = Math.max(del[id] || 0, t);
  const out: VaultData = {
    items: mergeById(a.items, b.items ?? [], del),
    memos: mergeById(a.memos, b.memos ?? [], del),
    deleted: del,
  };
  if (a.sync) out.sync = a.sync;
  return out;
}

export const newId = (rand: (n: number) => Uint8Array) =>
  Array.from(rand(16), (x) => x.toString(16).padStart(2, '0')).join('');
