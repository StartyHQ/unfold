import { queryOptions } from '@tanstack/react-query';
import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';

import { trackServer } from '@/lib/analytics.server';
import { requireUser } from '@/lib/auth.server';
import { openChat } from '@/lib/capabilities.server';
import { RESTORE_ID, isSchemeId } from '@/lib/color-schemes.js';
import {
  deleteDesignSchemeRow,
  designSchemes,
  insertDesignScheme,
} from '@/lib/design-schemes.server';
import { designPageId } from '@/lib/design-studio';
import {
  deleteProjectTheme,
  readDesignThemes,
  saveDefaultTheme,
  saveProjectTheme,
} from '@/lib/design-themes.server';
import { designVersions } from '@/lib/design-versions';
import { PublicError } from '@/lib/public-error';

const chatId = z
  .string()
  .max(85)
  .refine((id) => Boolean(designPageId(id)));
const versionId = z
  .string()
  .max(24)
  .regex(/^(?:(?:scheme|edit)-)?\d+$/);
// Only the engine's exact text-contrast repair rules can be persisted.
const repair =
  /^body(?:>[a-z][\w-]*:nth-of-type\([1-9]\d*\))*\{color:#[a-f0-9]{6}!important\}$/;
const schemeId = z.string().max(64).refine(isSchemeId);
const themeInput = z.object({
  scheme: schemeId,
  fonts: z.boolean(),
  surfaces: z.boolean(),
});

export const designSchemeInput = z.object({
  chat: chatId,
  base: versionId,
  latest: versionId,
  // A theme, or RESTORE_ID to copy the base version back as the newest one.
  scheme: z
    .string()
    .max(64)
    .refine((id) => id === RESTORE_ID || isSchemeId(id)),
  fixesCss: z
    .string()
    .max(256_000)
    .refine(
      (value) => !value || value.split('\n').every((line) => repair.test(line))
    ),
  fonts: z.boolean().default(false),
  surfaces: z.boolean().default(false),
  automatic: z.boolean().default(false),
});

export const getDesignThemes = createServerFn({ method: 'GET' })
  .validator(z.object({ chat: chatId.optional() }))
  .handler(async ({ data }) =>
    readDesignThemes((await requireUser()).id, data.chat)
  );

export const designThemesQuery = (viewerId: string, chat: string) =>
  queryOptions({
    queryKey: ['design-themes', viewerId, chat],
    queryFn: () => getDesignThemes({ data: { chat } }),
  });

export const setProjectTheme = createServerFn({ method: 'POST' })
  .validator(z.object({ chat: chatId, theme: themeInput.nullable() }))
  .handler(async ({ data }) => {
    const user = await requireUser();
    if (data.theme) {
      const { messages, running } = await openChat(data.chat, {
        userId: user.id,
      });
      if (running || !designVersions(messages, []).length)
        throw new PublicError(
          'Open a finished design before setting its project theme.'
        );
      await saveProjectTheme(user.id, data.chat, data.theme, messages.length);
    } else {
      await deleteProjectTheme(user.id, data.chat);
    }
    await trackServer(user.id, 'design_project_theme_changed', {
      enabled: Boolean(data.theme),
    });
    return readDesignThemes(user.id, data.chat);
  });

export const setDefaultTheme = createServerFn({ method: 'POST' })
  .validator(z.object({ chat: chatId, theme: themeInput.nullable() }))
  .handler(async ({ data }) => {
    const user = await requireUser();
    await saveDefaultTheme(user.id, data.theme);
    await trackServer(user.id, 'design_default_theme_changed', {
      enabled: Boolean(data.theme),
    });
    return readDesignThemes(user.id, data.chat);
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
    const restore = data.scheme === RESTORE_ID;
    if (
      restore &&
      (data.automatic ||
        data.fixesCss ||
        data.fonts ||
        data.surfaces ||
        data.base === latest.id)
    )
      throw new PublicError('Could not restore that version. Try again.');
    if (data.automatic) {
      const { project } = await readDesignThemes(user.id, data.chat);
      if (
        !project ||
        latest.theme ||
        latest.restored ||
        latest.id !== data.base ||
        latest.anchor < project.since ||
        recipes.some(
          ({ anchor, base }) => anchor === latest.anchor && base === latest.id
        ) ||
        data.scheme !== project.scheme ||
        data.fonts !== project.fonts ||
        data.surfaces !== project.surfaces
      )
        throw new PublicError(
          'The project theme changed. Reopen this design and try again.'
        );
    }
    const saved = await insertDesignScheme(
      user.id,
      data.chat,
      {
        anchor: latest.anchor,
        base: data.base,
        scheme: data.scheme,
        fixesCss: data.fixesCss,
        fonts: data.fonts,
        surfaces: data.surfaces,
        automatic: data.automatic,
      },
      recipes.at(-1)?.id ?? null
    );
    if (!saved)
      throw new PublicError(
        'The design changed. Open the latest version and try again.'
      );
    if (restore) {
      await trackServer(user.id, 'design_version_restored', {});
      return saved;
    }
    await trackServer(user.id, 'design_scheme_applied', {
      scheme: saved.scheme.startsWith('custom-') ? 'custom' : saved.scheme,
      fonts: saved.fonts,
      surfaces: saved.surfaces,
    });
    return saved;
  });

/**
 * Undo for a theme or restore: removes the version again, only while it is
 * still the newest one (nothing has been built on top of it).
 */
export const deleteDesignScheme = createServerFn({ method: 'POST' })
  .validator(z.object({ chat: chatId, id: z.number().int().positive() }))
  .handler(async ({ data }) => {
    const user = await requireUser();
    const [conversation, recipes] = await Promise.all([
      openChat(data.chat, { userId: user.id }),
      designSchemes(user.id, data.chat),
    ]);
    const latest = designVersions(
      conversation.messages,
      recipes,
      Boolean(conversation.running)
    ).at(-1);
    if (conversation.running || latest?.id !== `scheme-${data.id}`)
      throw new PublicError(
        'This version can’t be undone any more. Pick an older version and restore it instead.'
      );
    if (!(await deleteDesignSchemeRow(user.id, data.chat, data.id)))
      throw new PublicError(
        'This version can’t be undone any more. Pick an older version and restore it instead.'
      );
    await trackServer(user.id, 'design_scheme_undone', {});
    return { id: data.id };
  });
