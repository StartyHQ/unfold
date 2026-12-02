import { createServerFn } from '@tanstack/react-start';
import { setResponseHeader } from '@tanstack/react-start/server';
import { z } from 'zod';

import { trackServer } from '@/lib/analytics.server';
import { requireUser } from '@/lib/auth.server';
import {
  disableDesignShare,
  enableDesignShare,
  getSharedArtboard,
  readShareKey,
} from '@/lib/design-shares.server';
import { designPageId } from '@/lib/design-studio';

const chat = z.string().refine((id) => Boolean(designPageId(id)));

export const getDesignShare = createServerFn({ method: 'GET' })
  .validator(chat)
  .handler(async ({ data }) => {
    setResponseHeader('Cache-Control', 'private, no-store');
    return readShareKey((await requireUser()).id, data);
  });

export const createDesignShare = createServerFn({ method: 'POST' })
  .validator(chat)
  .handler(async ({ data }) => {
    setResponseHeader('Cache-Control', 'private, no-store');
    const user = await requireUser();
    const { key, created } = await enableDesignShare(user.id, data);
    if (created) await trackServer(user.id, 'design_share_enabled', {});
    return key;
  });

export const revokeDesignShare = createServerFn({ method: 'POST' })
  .validator(chat)
  .handler(async ({ data }) => {
    await disableDesignShare((await requireUser()).id, data);
    return null;
  });

// The unlisted link grants access to this projection only, never to a project ID.
export const viewSharedDesign = createServerFn({ method: 'POST' })
  .validator(z.uuidv4().catch(''))
  .handler(({ data }) => {
    setResponseHeader('Cache-Control', 'private, no-store');
    return data ? getSharedArtboard(data) : null;
  });
