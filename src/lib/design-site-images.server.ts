import { finishUpload, startUpload } from '@/lib/capabilities.server';
import { PublicError } from '@/lib/public-error';

const maxBytes = 8 * 1024 * 1024;

function rasterType(bytes: Uint8Array) {
  if (bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255)
    return ['image/jpeg', 'jpg'] as const;
  if ([137, 80, 78, 71, 13, 10, 26, 10].every((byte, i) => byte === bytes[i]))
    return ['image/png', 'png'] as const;
  const ascii = new TextDecoder().decode(bytes.subarray(0, 12));
  if (ascii.startsWith('RIFF') && ascii.endsWith('WEBP'))
    return ['image/webp', 'webp'] as const;
  throw new Error('Not a supported raster');
}

export async function pinSiteImage(source: string, userId: string) {
  // Only called for sources already approved by this member's saved design.
  let stage = 'reading source';
  try {
    const original = URL.parse(source);
    if (
      !original ||
      original.protocol !== 'https:' ||
      original.username ||
      original.password
    )
      throw new Error('Not a public HTTPS image');
    const response = await fetch(original, {
      redirect: 'manual',
      signal: AbortSignal.timeout(15_000),
    });
    if (
      !response.ok ||
      !response.body ||
      Number(response.headers.get('content-length')) > maxBytes
    )
      throw new Error('Could not read source');
    const reader = response.body.getReader();
    const chunks: Uint8Array[] = [];
    let size = 0;
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.length;
        if (size > maxBytes) {
          await reader.cancel();
          throw new Error('Image is too large');
        }
        chunks.push(value);
      }
    } finally {
      reader.releaseLock();
    }
    const bytes = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.length;
    }
    stage = 'checking image format';
    const [contentType, extension] = rasterType(bytes);
    stage = 'requesting a permanent file';
    const ticket = await startUpload(
      { name: `site-image.${extension}`, contentType, size },
      { userId }
    );
    stage = 'copying to permanent storage';
    const sent = await fetch(ticket.uploadUrl, {
      method: ticket.method,
      headers: ticket.headers,
      body: bytes,
      redirect: 'manual',
      signal: AbortSignal.timeout(20_000),
    });
    if (!sent.ok) {
      stage = `copying to permanent storage (HTTP ${sent.status})`;
      throw new Error('Could not copy image');
    }
    stage = 'finishing the permanent file';
    const file = await finishUpload(ticket.fileId, { userId });
    const stored = URL.parse(file.url);
    stage = 'checking the permanent file';
    if (
      stored?.protocol !== 'https:' ||
      stored.username ||
      stored.password ||
      stored.search ||
      stored.hash ||
      file.contentType !== contentType ||
      file.size !== size
    )
      throw new Error('Did not receive a permanent public file');
    return { source, url: stored.href, fileId: file.fileId };
  } catch (error) {
    console.error(
      'Publish image failed:',
      stage,
      error instanceof Error ? error.name : 'UnknownError'
    );
    throw new PublicError(
      'An image couldn’t be copied. Try again, or replace the missing image in Design before publishing.'
    );
  }
}
