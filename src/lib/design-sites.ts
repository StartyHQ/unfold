import { z } from 'zod';
import { boardChatSchema } from './design-board';

export const siteSlug = z
  .string()
  .min(3)
  .max(63)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);

export function suggestedSiteSlug(title: string) {
  return title
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+/, '')
    .slice(0, 63)
    .replace(/-+$/, '');
}

export const publishSiteInput = z.object({
  chat: boardChatSchema,
  revision: z.uuidv4().nullable(),
  slug: siteSlug,
  title: z.string().trim().min(1).max(80),
  description: z.string().trim().max(160),
  noindex: z.boolean(),
});

export type PublishSiteInput = z.infer<typeof publishSiteInput>;
