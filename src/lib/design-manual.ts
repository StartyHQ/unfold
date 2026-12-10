import { z } from 'zod';
import { boardChatSchema } from './design-board';

export function designLink(value: string) {
  const text = value.trim();
  if (
    !text ||
    [...text].some((char) => char.charCodeAt(0) <= 32 || char === '\\') ||
    text.startsWith('//')
  )
    return '';
  const scheme = /^[a-z][a-z\d+.-]*:/i.exec(text)?.[0].toLowerCase();
  if (scheme && !['https:', 'http:', 'mailto:', 'tel:'].includes(scheme))
    return '';
  return text;
}

const manualVersion = z.string().regex(/^(?:(?:edit|scheme)-)?\d{1,12}$/);
export const manualEditInput = z.object({
  chat: boardChatSchema,
  base: manualVersion,
  html: z.string().min(1).max(512_000),
  texts: z.number().int().min(0).max(1000),
  images: z.number().int().min(0).max(1000),
  uploads: z.array(z.string().regex(/^file_[A-Za-z0-9_-]{22}$/)).max(50),
});

export function editSummary(texts: number, images: number) {
  return [
    texts && `${texts} ${texts === 1 ? 'text' : 'texts'}`,
    images && `${images} ${images === 1 ? 'image' : 'images'}`,
  ]
    .filter(Boolean)
    .join(', ');
}
