import { and, eq, inArray } from 'drizzle-orm';
import { z } from 'zod';

import {
  campaignIdeaMedia,
  campaignIdeas,
  campaignInstagramPublications as publications,
  websiteCampaigns,
} from '@/db/schema';
import { trackServer } from '@/lib/analytics.server';
import { originalDraft, type PlatformDraft } from '@/lib/campaign-ideas';
import {
  connectPromptOf,
  finishUpload,
  runConnector,
  type Json,
} from '@/lib/capabilities.server';
import { db } from '@/lib/db.server';
import { PublicError } from '@/lib/public-error';

type Key = { campaign: string; idea: string };
type Publication = typeof publications.$inferSelect;
const numericId = z.string().regex(/^\d{1,32}$/);
const username = z.string().regex(/^[\w.]{1,30}$/);
const noPost = 'This Instagram post was not found.';

// Tools return Graph objects, sometimes wrapped in a data envelope. Never interpret a
// connector run ID, a container ID, or acceptance of an upload as a published media ID.
function graph<T>(out: Json, shape: z.ZodType<T>): T | undefined {
  let body = out;
  for (let i = 0; i < 3; i++) {
    if (!body || typeof body !== 'object' || Array.isArray(body) || body.error)
      return;
    const result = shape.safeParse(body);
    if (result.success) return result.data;
    body = body.data ?? null;
  }
}

export async function instagramDestination(userId: string) {
  try {
    const data = await runConnector(
      'instagram',
      'INSTAGRAM_GET_USER_INFO',
      { ig_user_id: 'me' },
      { userId }
    );
    const profile = graph(
      data,
      z.object({
        id: numericId.optional(),
        user_id: numericId.optional(),
        username,
      })
    );
    const id = profile?.user_id ?? profile?.id;
    if (!id || !profile)
      throw new PublicError(
        'Connect an Instagram Business or Creator account.'
      );
    return { account: { id, username: profile.username }, connect: null };
  } catch (error) {
    const connect = connectPromptOf(error);
    if (connect) return { account: null, connect };
    throw error;
  }
}

async function ownedIdea(userId: string, key: Key) {
  const [row] = await db()
    .select({ idea: campaignIdeas, board: websiteCampaigns.ideaBoard })
    .from(campaignIdeas)
    .innerJoin(
      websiteCampaigns,
      eq(websiteCampaigns.id, campaignIdeas.campaignId)
    )
    .where(
      and(
        eq(campaignIdeas.id, key.idea),
        eq(websiteCampaigns.id, key.campaign),
        eq(websiteCampaigns.userId, userId),
        eq(campaignIdeas.dismissed, false)
      )
    );
  if (row?.board?.version !== 2 || !row.board.platforms.includes('instagram'))
    throw new PublicError(noPost);
  return row.idea;
}

function scope(userId: string, ideaId: string) {
  return and(eq(publications.userId, userId), eq(publications.ideaId, ideaId));
}

function visible(row?: Publication) {
  return row ? { status: row.status, username: row.username } : null;
}

async function current(userId: string, idea: string) {
  const [row] = await db()
    .select()
    .from(publications)
    .where(scope(userId, idea));
  return row;
}

export async function instagramPublication(userId: string, key: Key) {
  await ownedIdea(userId, key);
  return visible(await current(userId, key.idea));
}

async function transition(
  row: Publication,
  from: Publication['status'][],
  patch: Partial<Pick<Publication, 'status' | 'containerId' | 'mediaId'>>
) {
  const [saved] = await db()
    .update(publications)
    .set({ ...patch, updatedAt: new Date() })
    .where(
      and(
        scope(row.userId, row.ideaId),
        eq(publications.attemptId, row.attemptId),
        inArray(publications.status, from)
      )
    )
    .returning();
  if (saved?.status === 'published')
    await trackServer(row.userId, 'campaign_post_published', {
      platform: 'instagram',
    });
  return saved;
}

function https(value: string | null) {
  const url = value ? URL.parse(value) : null;
  if (!url || url.protocol !== 'https:' || url.username || url.password)
    throw new PublicError(
      'This artwork could not be prepared. Nothing was sent.'
    );
  return url.href;
}

export async function publishInstagramPost(
  userId: string,
  data: Key & {
    media: string;
    accountId: string;
    draft: PlatformDraft;
    imageFile?: string;
  }
) {
  const idea = await ownedIdea(userId, data);
  const draft =
    idea.platformDrafts.instagram ?? originalDraft(idea.idea, 'instagram');
  if (
    draft?.caption.trim() !== data.draft.caption ||
    draft.artworkText.trim() !== data.draft.artworkText
  )
    throw new PublicError(
      'The Instagram draft changed. Review the saved draft and try again.'
    );
  const previous = await current(userId, idea.id);
  if (previous && previous.status !== 'failed') return visible(previous);

  const [media] = await db()
    .select()
    .from(campaignIdeaMedia)
    .where(
      and(
        eq(campaignIdeaMedia.id, data.media),
        eq(campaignIdeaMedia.userId, userId),
        eq(campaignIdeaMedia.ideaId, idea.id),
        eq(campaignIdeaMedia.status, 'done')
      )
    );
  if (!media?.url)
    throw new PublicError('Choose finished artwork before publishing.');
  const { account, connect } = await instagramDestination(userId);
  if (connect || !account)
    throw new PublicError('Connect your Instagram account before publishing.');
  if (account.id !== data.accountId)
    throw new PublicError(
      'The connected account changed. Review the new destination before posting.'
    );

  let asset: { image_url: string } | { media_type: 'REELS'; video_url: string };
  if (media.kind === 'video') {
    asset = { media_type: 'REELS', video_url: https(media.url) };
  } else {
    if (!data.imageFile)
      throw new PublicError(
        'The finished image did not upload. Nothing was sent.'
      );
    const file = await finishUpload(data.imageFile, { userId });
    if (file.contentType !== 'image/jpeg' || file.size > 8 * 1024 * 1024)
      throw new PublicError(
        'Instagram needs a JPEG under 8 MB. Nothing was sent.'
      );
    asset = { image_url: https(file.url) };
  }

  const values = {
    attemptId: crypto.randomUUID(),
    accountId: account.id,
    username: account.username,
    status: 'preparing' as const,
    containerId: null,
    mediaId: null,
    updatedAt: new Date(),
  };
  const [row] = await db()
    .insert(publications)
    .values({ ideaId: idea.id, userId, ...values })
    .onConflictDoUpdate({
      target: publications.ideaId,
      set: values,
      setWhere: and(
        eq(publications.userId, userId),
        eq(publications.status, 'failed')
      ),
    })
    .returning();
  if (!row) return visible(await current(userId, idea.id));

  let containerId: string | undefined;
  try {
    const prepared = await runConnector(
      'instagram',
      'INSTAGRAM_POST_IG_USER_MEDIA',
      { ig_user_id: row.accountId, caption: data.draft.caption, ...asset },
      { userId }
    );
    containerId = graph(prepared, z.object({ id: numericId }))?.id;
  } catch {
    // Creating a container cannot publish a post, even if the response was lost.
  }
  if (!containerId)
    return visible(await transition(row, ['preparing'], { status: 'failed' }));

  const sending = await transition(row, ['preparing'], {
    status: 'sending',
    containerId,
  });
  if (!sending) return visible(await current(userId, idea.id));
  try {
    const published = await runConnector(
      'instagram',
      'INSTAGRAM_POST_IG_USER_MEDIA_PUBLISH',
      {
        ig_user_id: row.accountId,
        creation_id: containerId,
        max_wait_seconds: 20,
      },
      { userId }
    );
    const id = graph(published, z.object({ id: numericId }))?.id;
    if (id && id !== containerId) {
      await transition(row, ['sending', 'uncertain'], {
        status: 'published',
        mediaId: id,
      });
      return visible(await current(userId, idea.id));
    }
  } catch {
    // The provider may have published before a timeout. Never send again blindly.
  }
  await transition(row, ['sending'], { status: 'uncertain' });
  return visible(await current(userId, idea.id));
}

export async function checkInstagramPublication(userId: string, key: Key) {
  await ownedIdea(userId, key);
  const row = await current(userId, key.idea);
  if (!row || row.status === 'failed' || row.status === 'published')
    return visible(row);
  if (
    row.status === 'preparing' &&
    Date.now() - row.updatedAt.getTime() > 300_000
  ) {
    await transition(row, ['preparing'], { status: 'failed' });
  } else if (row.containerId) {
    const { account } = await instagramDestination(userId);
    if (account?.id !== row.accountId)
      throw new PublicError(`Reconnect @${row.username} to check this post.`);
    const result = await runConnector(
      'instagram',
      'INSTAGRAM_GET_POST_STATUS',
      { creation_id: row.containerId, fields: 'status_code' },
      { userId }
    );
    const status = graph(
      result,
      z.object({ status_code: z.string() })
    )?.status_code;
    if (status === 'PUBLISHED')
      await transition(row, ['sending', 'uncertain'], { status: 'published' });
    else if (
      (status === 'ERROR' || status === 'EXPIRED') &&
      (row.status === 'uncertain' ||
        Date.now() - row.updatedAt.getTime() > 60_000)
    )
      await transition(row, ['sending', 'uncertain'], { status: 'failed' });
    else if (Date.now() - row.updatedAt.getTime() > 60_000)
      await transition(row, ['sending'], { status: 'uncertain' });
  }
  return visible(await current(userId, key.idea));
}
