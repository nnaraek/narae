// 암호화 핵심: 웹 금고(vault/index.html)와 같은 형식을 쓴다.
//   키   = PBKDF2-HMAC-SHA256(마스터 비밀번호, salt, 600000회) 32바이트
//   암호 = AES-256-GCM, iv 12바이트, ct = 암호문 || 인증태그(16바이트)  (WebCrypto와 동일)
//   저장 = { v:1, salt, iter, iv, ct } (모두 base64)

export type Provider = {
  randomBytes(n: number): Uint8Array;
  pbkdf2(pw: string, salt: Uint8Array, iterations: number, bytes: number): Promise<Uint8Array>;
  /** 결과는 암호문 뒤에 16바이트 인증태그를 붙인 형태 */
  aesGcmEncrypt(key: Uint8Array, iv: Uint8Array, data: Uint8Array): Promise<Uint8Array>;
  /** data 는 암호문 || 인증태그. 인증에 실패하면 예외를 던진다 */
  aesGcmDecrypt(key: Uint8Array, iv: Uint8Array, data: Uint8Array): Promise<Uint8Array>;
};

export const ITER = 600000;

const ALPHA = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const REV: Record<string, number> = {};
for (let i = 0; i < ALPHA.length; i++) REV[ALPHA[i]] = i;

export function b64(u8: Uint8Array): string {
  let out = '';
  for (let i = 0; i < u8.length; i += 3) {
    const n = (u8[i] << 16) | ((u8[i + 1] ?? 0) << 8) | (u8[i + 2] ?? 0);
    out += ALPHA[(n >> 18) & 63] + ALPHA[(n >> 12) & 63];
    out += i + 1 < u8.length ? ALPHA[(n >> 6) & 63] : '=';
    out += i + 2 < u8.length ? ALPHA[n & 63] : '=';
  }
  return out;
}

export function unb64(s: string): Uint8Array {
  const clean = s.replace(/[^A-Za-z0-9+/]/g, '');
  const out = new Uint8Array(Math.floor((clean.length * 3) / 4));
  let o = 0;
  for (let i = 0; i < clean.length; i += 4) {
    const a = REV[clean[i]], b = REV[clean[i + 1]];
    const c = i + 2 < clean.length ? REV[clean[i + 2]] : undefined;
    const d = i + 3 < clean.length ? REV[clean[i + 3]] : undefined;
    out[o++] = (a << 2) | (b >> 4);
    if (c !== undefined) out[o++] = ((b & 15) << 4) | (c >> 2);
    if (d !== undefined) out[o++] = ((c! & 3) << 6) | d;
  }
  return out;
}

export const hex = (u: Uint8Array) => Array.from(u, (x) => x.toString(16).padStart(2, '0')).join('');
const enc = new TextEncoder();
const dec = new TextDecoder();

export type Blob = { v?: number; salt: string; iter: number; iv: string; ct: string };

export class Crypto {
  constructor(private p: Provider) {}

  random = (n: number) => this.p.randomBytes(n);

  deriveKey(pw: string, salt: Uint8Array, iter: number) { return this.p.pbkdf2(pw, salt, iter, 32); }

  /** 동기화용 id / 토큰: 금고 암호화 키와는 다른 값 (다른 salt) */
  async syncCreds(name: string, pw: string) {
    const bits = await this.p.pbkdf2(pw, enc.encode('vault-sync-v1:' + name.trim().toLowerCase()), ITER, 48);
    return { id: hex(bits.slice(0, 16)), token: hex(bits.slice(16)), name: name.trim().toLowerCase() };
  }

  async sealBytes(key: Uint8Array, data: Uint8Array) {
    const iv = this.p.randomBytes(12);
    return { iv: b64(iv), ct: b64(await this.p.aesGcmEncrypt(key, iv, data)) };
  }
  async openBytes(key: Uint8Array, blob: { iv: string; ct: string }) {
    return this.p.aesGcmDecrypt(key, unb64(blob.iv), unb64(blob.ct));
  }
  async sealJson(key: Uint8Array, obj: unknown) { return this.sealBytes(key, enc.encode(JSON.stringify(obj))); }
  async openJson<T>(key: Uint8Array, blob: { iv: string; ct: string }): Promise<T> {
    return JSON.parse(dec.decode(await this.openBytes(key, blob))) as T;
  }

  /** 첨부파일: iv(12) || 암호문 || 태그 를 한 덩어리 바이트로 */
  async sealFile(key: Uint8Array, data: Uint8Array) {
    const iv = this.p.randomBytes(12);
    const ct = await this.p.aesGcmEncrypt(key, iv, data);
    const out = new Uint8Array(12 + ct.length);
    out.set(iv, 0); out.set(ct, 12);
    return out;
  }
  async openFile(key: Uint8Array, packed: Uint8Array) {
    return this.p.aesGcmDecrypt(key, packed.slice(0, 12), packed.slice(12));
  }
}
