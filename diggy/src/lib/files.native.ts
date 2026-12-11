import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

export type Picked = { name: string; size: number; mime: string; bytes: Uint8Array };

const temps: File[] = [];

/** 임시 파일을 만들어 공유 시트(저장/열기)를 띄운다. 복호화된 파일은 잠그면 지운다 */
export async function shareFile(name: string, data: Uint8Array | string, mime: string) {
  const f = new File(Paths.cache, name.replace(/[^\w.\-가-힣 ]/g, '_'));
  if (f.exists) f.delete();
  f.create();
  f.write(data);
  temps.push(f);
  if (!(await Sharing.isAvailableAsync())) throw new Error('이 기기에서는 공유/열기를 지원하지 않습니다');
  await Sharing.shareAsync(f.uri, { mimeType: mime });
}

export async function pickFile(accept: string): Promise<Picked | null> {
  const r = await DocumentPicker.getDocumentAsync({ type: accept.split(','), copyToCacheDirectory: true });
  if (r.canceled || !r.assets[0]) return null;
  const a = r.assets[0];
  const f = new File(a.uri);
  const bytes = await f.bytes();
  try { f.delete(); } catch { /* 캐시 정리 실패는 무시 */ }
  return { name: a.name, size: a.size ?? bytes.length, mime: a.mimeType ?? 'application/octet-stream', bytes };
}

export function cleanupTemp() {
  while (temps.length) { const f = temps.pop()!; try { if (f.exists) f.delete(); } catch { /* 무시 */ } }
}
