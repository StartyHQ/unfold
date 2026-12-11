import { queryOptions } from '@tanstack/react-query';
import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { trackServer } from '@/lib/analytics.server';
import { requireUser } from '@/lib/auth.server';
import {
  capabilityJob,
  finishUpload,
  openChat,
  startCapability,
} from '@/lib/capabilities.server';
import { boardChatSchema, boardImages } from '@/lib/design-board';
import {
  addEditImage,
  listEditImages,
  readEditImage,
  saveEditImage,
} from '@/lib/design-edit-images.server';
import { designImageUrls } from '@/lib/design-image';
import { editSummary, manualEditInput } from '@/lib/design-manual';
import { cleanManualDesign } from '@/lib/design-manual.server';
import { reserveDesignCredits } from '@/lib/design-plans.server';
import {
  deleteDesignSchemeRow,
  designSchemes,
  insertDesignScheme,
} from '@/lib/design-schemes.server';
import { designVersions, manualImageUrls } from '@/lib/design-versions';
import { deckProject } from '@/lib/decks.server';
import { creditCosts } from '@/lib/pricing-plans';
import { PublicError } from '@/lib/public-error';

function changed() {
  return new PublicError(
    'The design changed. Open the newest version and try again.'
  );
}

export const saveManualDesign = createServerFn({ method: 'POST' })
  .validator(manualEditInput)
  .handler(async ({ data }) => {
    const { id: userId } = await requireUser();
    const [conversation, recipes, generated] = await Promise.all([
      openChat(data.chat, { userId }),
      designSchemes(userId, data.chat),
      listEditImages(userId, data.chat),
    ]);
    const latest = designVersions(
      conversation.messages,
      recipes,
      Boolean(conversation.running)
    ).at(-1);
    if (conversation.running || latest?.id !== data.base) throw changed();
    const summary = editSummary(data.texts, data.images, data.sections);
    if (!summary || new TextEncoder().encode(data.html).byteLength > 512 * 1024)
      throw new PublicError('This edit is empty or too large to save.');
    const uploads = await Promise.all(
      data.uploads.map(async (id) => {
        const file = await finishUpload(id, { userId });
        if (
          !['image/jpeg', 'image/png', 'image/webp'].includes(
            file.contentType
          ) ||
          URL.parse(file.url)?.protocol !== 'https:'
        )
          throw new PublicError('Choose a JPEG, PNG, or WebP image.');
        return { url: file.url, fileId: file.fileId };
      })
    );
    const approved = new Set([
      ...latest.images,
      ...boardImages(conversation.messages).keys(),
      ...recipes.flatMap((row) => manualImageUrls(row.manualImages)),
      ...uploads.map(({ url }) => url),
      ...generated.flatMap(({ url }) => (url ? [url] : [])),
    ]);
    const clean = cleanManualDesign(data.html, approved);
    if (new TextEncoder().encode(clean.html).byteLength > 512 * 1024)
      throw new PublicError('This edit is too large to save.');
    const saved = await insertDesignScheme(
      userId,
      data.chat,
      {
        anchor: latest.anchor,
        base: latest.id,
        scheme: 'manual-edit',
        fixesCss: '',
        automatic: false,
        manualHtml: clean.html,
        manualSummary: summary,
        manualImages: clean.images.map(
          (url) => uploads.find((upload) => upload.url === url) ?? url
        ),
      },
      recipes.at(-1)?.id ?? null
    );
    if (!saved) throw changed();
    return saved;
  });

export const undoManualDesign = createServerFn({ method: 'POST' })
  .validator(
    z.object({ chat: boardChatSchema, id: z.number().int().positive() })
  )
  .handler(async ({ data }) => {
    const { id: userId } = await requireUser();
    const [conversation, recipes] = await Promise.all([
      openChat(data.chat, { userId }),
      designSchemes(userId, data.chat),
    ]);
    const latest = designVersions(
      conversation.messages,
      recipes,
      Boolean(conversation.running)
    ).at(-1);
    if (
      conversation.running ||
      latest?.id !== `edit-${data.id}` ||
      !(await deleteDesignSchemeRow(userId, data.chat, data.id))
    )
      throw changed();
    return { id: data.id };
  });

const project = z.object({ chat: boardChatSchema });
export const getEditImageJobs = createServerFn({ method: 'GET' })
  .validator(project)
  .handler(async ({ data }) => {
    const { id } = await requireUser();
    return listEditImages(id, data.chat);
  });

export const editImageJobsQuery = (chat: string) =>
  queryOptions({
    queryKey: ['edit-image-jobs', chat],
    queryFn: () => getEditImageJobs({ data: { chat } }),
  });

export const generateEditImage = createServerFn({ method: 'POST' })
  .validator(
    project.extend({
      description: z.string().trim().min(3).max(500),
      presentation: z.boolean().optional(),
      shape: z.enum([
        'square_hd',
        'portrait_4_3',
        'landscape_4_3',
        'landscape_16_9',
      ]),
    })
  )
  .handler(async ({ data }) => {
    const { id: userId } = await requireUser();
    if (data.presentation) {
      const deck = await deckProject(userId, data.chat);
      if (!deck?.versions.length || deck.project.deckGeneration)
        throw new PublicError(
          'Open a finished presentation before generating an image.'
        );
    } else {
      const chat = await openChat(data.chat, { userId });
      if (chat.running || !designVersions(chat.messages, []).length)
        throw new PublicError(
          'Open a finished design before generating an image.'
        );
    }
    const release = await reserveDesignCredits(userId, creditCosts.revision);
    const job = await startCapability(
      'text_to_image@2',
      {
        prompt: `Make one raster image asset for ${data.presentation ? 'a premium presentation slide with a clear editorial art direction' : 'an interface image slot'}. Use the subject and requested mood below, with a clean composition, an uncluttered focal point and enough space around it to crop. Fit the requested frame. Do not draw an interface, mockup, watermark, captions or readable text.\nImage brief: ${data.description}`,
        image_size: data.shape,
        output_format: 'jpeg',
      },
      { userId }
    ).catch(async (error: unknown) => {
      await release().catch(console.error);
      throw error;
    });
    await addEditImage({
      jobId: job.job_id,
      userId,
      chatId: data.chat,
      description: data.description,
    });
    return { jobId: job.job_id, description: data.description, url: null };
  });

export const finishEditImage = createServerFn({ method: 'POST' })
  .validator(project.extend({ jobId: z.string().min(1).max(100) }))
  .handler(async ({ data }) => {
    const { id: userId } = await requireUser();
    const existing = await readEditImage(userId, data.chat, data.jobId);
    if (!existing)
      throw new PublicError('That image doesn’t belong to this project.');
    if (existing.url) return existing.url;
    const result = await capabilityJob(data.jobId, { userId });
    const output = result.outputs?.image_url ?? result.url;
    const url =
      typeof output === 'string'
        ? designImageUrls([{ url: output, title: '', kind: 'image' }])[0]
        : undefined;
    if (result.status !== 'done' || !url)
      throw new PublicError(
        'That image couldn’t be generated. Try another description.'
      );
    if (await saveEditImage(userId, data.chat, data.jobId, url)) {
      const deck = await deckProject(userId, data.chat);
      await trackServer(
        userId,
        deck ? 'deck_image_generated' : 'design_image_generated',
        { image_count: 1 }
      );
    }
    return url;
  });
