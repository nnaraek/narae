// Supabase RPC (서버에는 암호문만 저장). 웹 금고(vault/index.html)와 같은 프로토콜.
export const SYNC = {
  url: 'https://upklxorjxfiljuwlnthj.supabase.co',
  key: 'sb_publishable_wj9ItQdv5tD_gF8Xrz0CFA_4m_yumu8', // 공개해도 되는 키 (RLS + RPC 토큰 검증으로 보호)
};

export type RemoteBlob = { exists: boolean; salt: string; iter: number; iv: string; ct: string; version: number };
export type PutResult = { ok: boolean; conflict?: boolean; version?: number };

export async function rpc<T>(fn: string, args: Record<string, unknown>): Promise<T> {
  let r: Response;
  try {
    r = await fetch(`${SYNC.url}/rest/v1/rpc/${fn}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: SYNC.key },
      body: JSON.stringify(args),
    });
  } catch {
    throw new Error('오프라인 (나중에 다시 동기화됩니다)');
  }
  if (r.status === 401 || r.status === 403) throw new Error('인증 실패: 동기화 이름 또는 마스터 비밀번호가 다릅니다');
  if (!r.ok) throw new Error('서버 오류 (' + r.status + ')');
  return r.json() as Promise<T>;
}

export const remoteGet = (id: string, token: string) => rpc<RemoteBlob>('vault_get', { p_id: id, p_token: token });
export const remotePut = (id: string, token: string, b: { salt: string; iter: number; iv: string; ct: string }, expected: number) =>
  rpc<PutResult>('vault_put', { p_id: id, p_token: token, p_salt: b.salt, p_iter: b.iter, p_iv: b.iv, p_ct: b.ct, p_expected: expected });
export const remoteDelete = (id: string, token: string) => rpc<unknown>('vault_delete', { p_id: id, p_token: token });
