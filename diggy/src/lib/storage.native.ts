// 네이티브 저장소: 금고는 암호화된 파일 하나, 첨부는 att/<id>.enc (모두 앱 전용 문서 폴더)
import { Directory, File, Paths } from 'expo-file-system';

const vaultFile = () => new File(Paths.document, 'diggy-vault.json');
const attDir = () => new Directory(Paths.document, 'att');
const attFile = (id: string) => new File(attDir(), id + '.enc');

export const storage = {
  async readVault(): Promise<string | null> {
    const f = vaultFile();
    return f.exists ? f.text() : null;
  },
  async writeVault(text: string) {
    const f = vaultFile();
    if (!f.exists) f.create();
    f.write(text);
  },
  async readAtt(id: string): Promise<Uint8Array | null> {
    const f = attFile(id);
    return f.exists ? f.bytes() : null;
  },
  async writeAtt(id: string, bytes: Uint8Array) {
    const d = attDir();
    if (!d.exists) d.create({ intermediates: true, idempotent: true });
    const f = attFile(id);
    if (!f.exists) f.create();
    f.write(bytes);
  },
  async deleteAtt(id: string) {
    const f = attFile(id);
    if (f.exists) f.delete();
  },
  async wipe() {
    const f = vaultFile();
    if (f.exists) f.delete();
    const d = attDir();
    if (d.exists) d.delete();
  },
};
