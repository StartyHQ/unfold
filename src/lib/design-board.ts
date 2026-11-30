import { z } from 'zod';

import { designImageUrls } from '@/lib/design-image';
import { completeDesignReply } from '@/lib/design-studio';
import type { ChatFile } from '@/lib/chat-files';

export const boardLimit = 12;
export const boardChatSchema = z
  .string()
  .regex(/^conversational_agent:[A-Za-z0-9_-]{1,64}$/);

const coordinateLimit = 1_000_000;
const coordinate = z.number().min(-coordinateLimit).max(coordinateLimit);
const pointSchema = z.object({ x: coordinate, y: coordinate });
export type CanvasPoint = z.infer<typeof pointSchema>;
export const scaleStops = [25, 33, 50, 67, 75, 100, 125, 150, 200];
const objectScale = z.number().int().min(25).max(200);
const sheetSchema = pointSchema.extend({
  scale: objectScale.nullable().optional(),
});
export type SheetPlacement = z.infer<typeof sheetSchema>;

export function canvasPosition(x: number, y: number): CanvasPoint {
  const round = (n: number) =>
    Math.round(Math.max(-coordinateLimit, Math.min(coordinateLimit, n)));
  return { x: round(x), y: round(y) };
}

export function imageCanvasPoint(item: ImagePlacement): CanvasPoint {
  if (item.space === 'canvas') return item;
  // Keep the old board's relative arrangement below the original sheet.
  return {
    x: (item.x - 50) * 9,
    y: 940 + (item.y - 14) * 5,
  };
}

const placementSchema = z
  .object({
    url: z
      .string()
      .max(2048)
      .refine(
        (url) => designImageUrls([{ url, kind: 'image', title: '' }])[0] === url
      ),
    ...pointSchema.shape,
    space: z.literal('canvas').optional(),
    scale: objectScale.optional(),
  })
  .refine(
    ({ x, y, space }) =>
      space === 'canvas' || (x >= 12 && x <= 88 && y >= 14 && y <= 86)
  );

export const saveBoardSchema = z.object({
  chatId: boardChatSchema,
  revision: z.number().int().min(0).max(2_147_483_646),
  sheet: sheetSchema.nullable().optional(),
  placements: z
    .array(placementSchema)
    .max(boardLimit)
    .refine(
      (items) => new Set(items.map(({ url }) => url)).size === items.length
    ),
});

export type ImagePlacement = z.infer<typeof placementSchema>;

export type DesignBoard = {
  placements: ImagePlacement[];
  sheet: SheetPlacement | null;
  revision: number;
};

export type BoardEdit = (board: DesignBoard) => DesignBoard;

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
