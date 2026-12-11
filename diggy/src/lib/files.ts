// 웹(테스트용) 파일 입출력
export type Picked = { name: string; size: number; mime: string; bytes: Uint8Array };

export async function shareFile(name: string, data: Uint8Array | string, mime: string) {
  const blob = new Blob([typeof data === 'string' ? data : (data as BlobPart)], { type: mime });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

export function pickFile(accept: string): Promise<Picked | null> {
  return new Promise((resolve) => {
    const i = document.createElement('input');
    i.type = 'file'; i.accept = accept;
    i.onchange = async () => {
      const f = i.files?.[0];
      resolve(f ? { name: f.name, size: f.size, mime: f.type, bytes: new Uint8Array(await f.arrayBuffer()) } : null);
    };
    i.click();
  });
}

export const cleanupTemp = () => {};
