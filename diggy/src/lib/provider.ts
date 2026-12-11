// 웹/Node 용 암호 공급자 (WebCrypto). 네이티브는 provider.native.ts 가 대신 쓰인다.
import type { Provider } from './cryptoCore';

const subtle = globalThis.crypto.subtle;
const aes = (key: Uint8Array, use: 'encrypt' | 'decrypt') =>
  subtle.importKey('raw', key as BufferSource, 'AES-GCM', false, [use]);

export const provider: Provider = {
  randomBytes: (n) => globalThis.crypto.getRandomValues(new Uint8Array(n)),
  async pbkdf2(pw, salt, iterations, bytes) {
    const base = await subtle.importKey('raw', new TextEncoder().encode(pw), 'PBKDF2', false, ['deriveBits']);
    return new Uint8Array(
      await subtle.deriveBits({ name: 'PBKDF2', salt: salt as BufferSource, iterations, hash: 'SHA-256' }, base, bytes * 8),
    );
  },
  async aesGcmEncrypt(key, iv, data) {
    return new Uint8Array(await subtle.encrypt({ name: 'AES-GCM', iv: iv as BufferSource }, await aes(key, 'encrypt'), data as BufferSource));
  },
  async aesGcmDecrypt(key, iv, data) {
    return new Uint8Array(await subtle.decrypt({ name: 'AES-GCM', iv: iv as BufferSource }, await aes(key, 'decrypt'), data as BufferSource));
  },
};
