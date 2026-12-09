import { queryOptions } from '@tanstack/react-query';
import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';

import { trackServer } from '@/lib/analytics.server';
import { requireUser } from '@/lib/auth.server';
import { openChat } from '@/lib/capabilities.server';
import { COLOR_SCHEMES } from '@/lib/color-schemes.js';
import { designSchemes, insertDesignScheme } from '@/lib/design-schemes.server';
import { designPageId } from '@/lib/design-studio';
import { designVersions } from '@/lib/design-versions';
import { PublicError } from '@/lib/public-error';

const chatId = z
  .string()
  .max(85)
  .refine((id) => Boolean(designPageId(id)));
const versionId = z
  .string()
  .max(24)
  .regex(/^(?:scheme-)?\d+$/);
// Only the engine's exact text-contrast repair rules can be persisted.
const repair =
  /^body(?:>[a-z][\w-]*:nth-of-type\([1-9]\d*\))*\{color:#[a-f0-9]{6}!important\}$/;
export const designSchemeInput = z.object({
  chat: chatId,
  base: versionId,
  latest: versionId,
  scheme: z
    .string()
    .refine((id) => COLOR_SCHEMES.some((scheme) => scheme.id === id)),
  fixesCss: z
    .string()
    .max(256_000)
    .refine(
      (value) => !value || value.split('\n').every((line) => repair.test(line))
    ),
  fonts: z.boolean().default(false),
});

export const getDesignSchemes = createServerFn({ method: 'GET' })
  .validator(z.object({ chat: chatId }))
  .handler(async ({ data }) => {
    const user = await requireUser();
    return designSchemes(user.id, data.chat);
  });

export const designSchemesQuery = (viewerId: string, chat: string) =>
  queryOptions({
    queryKey: ['design-schemes', viewerId, chat],
    queryFn: () => getDesignSchemes({ data: { chat } }),
  });

export const saveDesignScheme = createServerFn({ method: 'POST' })
  .validator(designSchemeInput)
  .handler(async ({ data }) => {
    const user = await requireUser();
    const [conversation, recipes] = await Promise.all([
      openChat(data.chat, { userId: user.id }),
      designSchemes(user.id, data.chat),
    ]);
    const versions = designVersions(
      conversation.messages,
      recipes,
      Boolean(conversation.running)
    );
    const latest = versions.at(-1);
    if (
      !latest ||
      conversation.running ||
      latest.id !== data.latest ||
      !versions.some(({ id }) => id === data.base)
    )
      throw new PublicError(
        'The design changed. Open the latest version and try again.'
      );
    const saved = await insertDesignScheme(user.id, data.chat, {
      anchor: latest.anchor,
      base: data.base,
      scheme: data.scheme,
      fixesCss: data.fixesCss,
      fonts: data.fonts,
    });
    if (!saved) throw new PublicError('Could not save the theme. Try again.');
    await trackServer(user.id, 'design_scheme_applied', {
      scheme: saved.scheme,
    });
    return saved;
  });
