import { z } from 'zod';

import { designImageUrls } from '@/lib/design-image';
import { completeDesignReply } from '@/lib/design-studio';
import type { ChatFile } from '@/lib/chat-files';

export const boardLimit = 12;
export const boardChatSchema = z
  .string()
  .regex(/^conversational_agent:[A-Za-z0-9_-]{1,64}$/);

export function boardPosition(x: number, y: number) {
  return {
    x: Math.round(Math.min(88, Math.max(12, x)) * 10) / 10,
    y: Math.round(Math.min(86, Math.max(14, y)) * 10) / 10,
  };
}

const placementSchema = z.object({
  url: z
    .string()
    .max(2048)
    .refine(
      (url) => designImageUrls([{ url, kind: 'image', title: '' }])[0] === url
    ),
  x: z.number().min(12).max(88),
  y: z.number().min(14).max(86),
});

export const saveBoardSchema = z.object({
  chatId: boardChatSchema,
  revision: z.number().int().min(0).max(2_147_483_646),
  placements: z
    .array(placementSchema)
    .max(boardLimit)
    .refine(
      (items) => new Set(items.map(({ url }) => url)).size === items.length
    ),
});

export type ImagePlacement = z.infer<typeof placementSchema>;

export function boardImages(
  messages: readonly {
    role: string;
    stopped?: boolean;
    failed?: boolean;
    files?: readonly ChatFile[];
  }[]
) {
  const images = new Map<string, string>();
  for (const message of [...messages].reverse()) {
    if (!completeDesignReply(message)) continue;
    for (const file of message.files ?? []) {
      const [url] = designImageUrls([file]);
      if (url && url.length <= 2048 && !images.has(url))
        images.set(url, file.title);
    }
  }
  return images;
}
