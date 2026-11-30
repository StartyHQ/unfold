import type { ChatFile } from './chat-files.ts';

export const designImageAttribute = 'data-sightline-image';

// Only files actually returned by a tool, on Starty's media host. The HTML
// attribute is a lookup key, never a URL to fetch on its own.
export function designImageUrls(files: readonly ChatFile[] = []) {
  return files.flatMap(({ url, kind }) => {
    if (kind !== 'image') return [];
    const parsed = URL.parse(url);
    return parsed?.origin === 'https://cdn.capabilities.starty.ai' &&
      !parsed.username &&
      !parsed.password &&
      /\.(?:jpe?g|png|webp)$/i.test(parsed.pathname)
      ? [parsed.href]
      : [];
  });
}

export type EmbeddedDesignImage = {
  data: string;
  width: number;
  height: number;
};

const maxBytes = 8 * 1024 * 1024;

export async function loadDesignImage(
  url: string,
  signal: AbortSignal
): Promise<EmbeddedDesignImage> {
  const response = await fetch(url, {
    credentials: 'omit',
    redirect: 'error',
    referrerPolicy: 'no-referrer',
    signal: AbortSignal.any([signal, AbortSignal.timeout(20_000)]),
  });
  const type = response.headers.get('content-type')?.split(';')[0];
  if (
    !response.ok ||
    !type ||
    !['image/jpeg', 'image/png', 'image/webp'].includes(type) ||
    Number(response.headers.get('content-length')) > maxBytes ||
    !response.body
  )
    throw new Error('Image could not be read');

  const parts: BlobPart[] = [];
  const reader = response.body.getReader();
  let size = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) {
        await reader.cancel();
        throw new Error('Image is too large');
      }
      parts.push(value.slice());
    }
  } finally {
    reader.releaseLock();
  }
  const blob = new Blob(parts, { type });
  const bitmap = await createImageBitmap(blob);
  const { width, height } = bitmap;
  bitmap.close();
  const data = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('Image could not be embedded'));
    };
    reader.onerror = () => reject(new Error('Image could not be embedded'));
    reader.readAsDataURL(blob);
  });
  return { data, width, height };
}
