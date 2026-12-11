// 웹(테스트용) 저장소: localStorage. 네이티브는 storage.native.ts
import { b64, unb64 } from './cryptoCore';

const VAULT = 'diggy.vault';
const att = (id: string) => 'diggy.att.' + id;

export const storage = {
  async readVault(): Promise<string | null> { return localStorage.getItem(VAULT); },
  async writeVault(text: string) { localStorage.setItem(VAULT, text); },
  async readAtt(id: string): Promise<Uint8Array | null> {
    const s = localStorage.getItem(att(id));
    return s ? unb64(s) : null;
  },
  async writeAtt(id: string, bytes: Uint8Array) { localStorage.setItem(att(id), b64(bytes)); },
  async deleteAtt(id: string) { localStorage.removeItem(att(id)); },
  async wipe() {
    Object.keys(localStorage).filter((k) => k.startsWith('diggy.')).forEach((k) => localStorage.removeItem(k));
  },
};
