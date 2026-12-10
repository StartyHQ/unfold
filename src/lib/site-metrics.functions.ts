import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireUser } from '@/lib/auth.server';
import { boardChatSchema } from '@/lib/design-board';
import { designSiteMetrics } from '@/lib/site-metrics.server';

export const getSiteMetrics = createServerFn({ method: 'GET' })
  .validator(
    z.object({ chat: boardChatSchema, kind: z.enum(['share', 'site']) })
  )
  .handler(async ({ data }) =>
    designSiteMetrics((await requireUser()).id, data.chat, data.kind)
  );
