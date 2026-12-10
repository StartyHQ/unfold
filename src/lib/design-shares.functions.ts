import { createServerFn } from '@tanstack/react-start';
import { setResponseHeader } from '@tanstack/react-start/server';
import { z } from 'zod';

import { trackServer } from '@/lib/analytics.server';
import { requireUser } from '@/lib/auth.server';
import {
  disableDesignShare,
  deckShareOptions,
  enableDesignShare,
  getSharedArtboard,
  readShareKey,
  saveDeckShare,
} from '@/lib/design-shares.server';
import { designPageId } from '@/lib/design-studio';

const chat = z.string().refine((id) => Boolean(designPageId(id)));

export const getDeckShare = createServerFn({ method: 'GET' })
  .validator(chat)
  .handler(async ({ data }) => {
    setResponseHeader('Cache-Control', 'private, no-store');
    return deckShareOptions((await requireUser()).id, data);
  });

export const configureDeckShare = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      chat,
      allowDownload: z.boolean(),
      rotate: z.boolean().default(false),
    })
  )
  .handler(async ({ data }) => {
    setResponseHeader('Cache-Control', 'private, no-store');
    const { id } = await requireUser();
    const before = await readShareKey(id, data.chat);
    const result = await saveDeckShare(
      id,
      data.chat,
      data.allowDownload,
      data.rotate
    );
    if (!before) await trackServer(id, 'design_share_enabled', {});
    return result;
  });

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
