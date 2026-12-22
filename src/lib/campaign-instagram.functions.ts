import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';

import { requireUser } from '@/lib/auth.server';
import {
  checkInstagramPublication,
  instagramDestination,
  instagramPublication,
  publishInstagramPost,
} from '@/lib/campaign-instagram.server';
import { platformDraftInput } from '@/lib/campaign-ideas';

const key = z.object({ campaign: z.uuid(), idea: z.uuid() });

export const getInstagramDestination = createServerFn({
  method: 'GET',
}).handler(async () => instagramDestination((await requireUser()).id));

export const getInstagramPublication = createServerFn({ method: 'GET' })
  .validator(key)
  .handler(async ({ data }) =>
    instagramPublication((await requireUser()).id, data)
  );

export const confirmInstagramPublish = createServerFn({ method: 'POST' })
  .validator(
    key.extend({
      media: z.uuid(),
      accountId: z.string().regex(/^\d{1,32}$/),
      draft: platformDraftInput,
      imageFile: z
        .string()
        .regex(/^file_[A-Za-z0-9_-]{22}$/)
        .optional(),
    })
  )
  .handler(async ({ data }) =>
    publishInstagramPost((await requireUser()).id, data)
  );

export const refreshInstagramPublication = createServerFn({ method: 'POST' })
  .validator(key)
  .handler(async ({ data }) =>
    checkInstagramPublication((await requireUser()).id, data)
  );
