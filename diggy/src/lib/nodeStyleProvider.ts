// Node 의 crypto 와 같은 모양의 모듈(react-native-quick-crypto 포함)로 Provider 를 만든다.
// 앱에서는 quick-crypto 를, 테스트에서는 node:crypto 를 넣어 같은 코드를 검증한다.
import type { Provider } from './cryptoCore';

type NodeLike = {
  randomBytes(n: number): Uint8Array;
  pbkdf2(pw: string, salt: Uint8Array, iter: number, len: number, digest: string, cb: (err: Error | null, key: Uint8Array) => void): void;
  createCipheriv(alg: string, key: Uint8Array, iv: Uint8Array): any;
  createDecipheriv(alg: string, key: Uint8Array, iv: Uint8Array): any;
};

const cat = (...parts: Uint8Array[]) => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
};

export function providerFromNodeCrypto(c: NodeLike): Provider {
  return {
    randomBytes: (n) => new Uint8Array(c.randomBytes(n)),
    pbkdf2: (pw, salt, iter, len) =>
      new Promise((resolve, reject) =>
        c.pbkdf2(pw, salt, iter, len, 'sha256', (err, key) => (err ? reject(err) : resolve(new Uint8Array(key)))),
      ),
    async aesGcmEncrypt(key, iv, data) {
      const cipher = c.createCipheriv('aes-256-gcm', key, iv);
      const body = new Uint8Array(cipher.update(data));
      const last = new Uint8Array(cipher.final());
      const tag = new Uint8Array(cipher.getAuthTag());
      return cat(body, last, tag);
    },
    async aesGcmDecrypt(key, iv, data) {
      const body = data.slice(0, data.length - 16), tag = data.slice(data.length - 16);
      const d = c.createDecipheriv('aes-256-gcm', key, iv);
      d.setAuthTag(tag);
      const out = new Uint8Array(d.update(body));
      const last = new Uint8Array(d.final()); // 인증 실패면 여기서 예외
      return cat(out, last);
    },
  };
}
