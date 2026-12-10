import { createServerFn } from '@tanstack/react-start';
import { setResponseHeader } from '@tanstack/react-start/server';
import { z } from 'zod';
import { requireUser } from '@/lib/auth.server';
import { boardChatSchema } from '@/lib/design-board';
import { publishSiteInput } from '@/lib/design-sites';
import {
  publishSite,
  siteStatus,
  unpublishSite,
} from '@/lib/design-sites.server';

export const getDesignSite = createServerFn({ method: 'GET' })
  .validator(boardChatSchema)
  .handler(async ({ data }) => {
    setResponseHeader('Cache-Control', 'private, no-store');
    return siteStatus((await requireUser()).id, data);
  });

export const publishDesignSite = createServerFn({ method: 'POST' })
  .validator(publishSiteInput)
  .handler(async ({ data }) => publishSite((await requireUser()).id, data));

export const unpublishDesignSite = createServerFn({ method: 'POST' })
  .validator(z.object({ chat: boardChatSchema, revision: z.uuidv4() }))
  .handler(async ({ data }) =>
    unpublishSite((await requireUser()).id, data.chat, data.revision)
  );
