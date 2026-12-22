import {
  boolean,
  customType,
  integer,
  index,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

import { users } from '@/db/auth-users';
import type { ImagePlacement, SheetPlacement } from '@/lib/design-board';
import type { ManualImageAsset } from '@/lib/design-versions';

export * from './payments';

export const designCreditUsage = pgTable(
  'design_credit_usage',
  {
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    month: text().notNull(),
    spent: integer().notNull(),
  },
  (usage) => [primaryKey({ columns: [usage.userId, usage.month] })]
);

export const designTeamSeats = pgTable(
  'design_team_seats',
  {
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    memberId: uuid()
      .notNull()
      .unique()
      .references(() => users.id, { onDelete: 'cascade' }),
    seat: integer().notNull(),
  },
  (seat) => [primaryKey({ columns: [seat.userId, seat.seat] })]
);

export const designBoards = pgTable(
  'design_boards',
  {
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    chatId: text().notNull(),
    placements: jsonb().$type<ImagePlacement[]>().notNull(),
    sheet: jsonb().$type<SheetPlacement>(),
    revision: integer().notNull(),
  },
  (board) => [primaryKey({ columns: [board.userId, board.chatId] })]
);

export const designProjects = pgTable(
  'design_projects',
  {
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    chatId: text().notNull(),
    title: text().notNull(),
    kind: text({ enum: ['design', 'deck'] })
      .notNull()
      .default('design'),
    outline: jsonb().$type<import('@/lib/deck').DeckDraft>(),
    outlineRevision: integer().notNull().default(0),
    deckGeneration: jsonb().$type<import('@/lib/deck').DeckGeneration>(),
    deckEditedAt: timestamp({ withTimezone: true }),
  },
  (project) => [primaryKey({ columns: [project.userId, project.chatId] })]
);

export const studioPreferences = pgTable('studio_preferences', {
  userId: uuid()
    .primaryKey()
    .references(() => users.id, { onDelete: 'cascade' }),
  lastProduct: text({
    enum: ['designs', 'presentations', 'campaigns'],
  }).notNull(),
});

export const brandKits = pgTable(
  'brand_kits',
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    site: text().notNull().default(''),
    kit: jsonb().$type<import('@/lib/brand-kit').BrandKit>().notNull(),
    revision: integer().notNull().default(0),
    scannedAt: timestamp({ withTimezone: true }),
  },
  (kit) => [index().on(kit.userId)]
);

export const campaigns = pgTable(
  'campaigns',
  {
    title: text(),
    id: uuid().primaryKey().defaultRandom(),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    brandKitId: uuid()
      .notNull()
      .references(() => brandKits.id, { onDelete: 'cascade' }),
    platforms: jsonb()
      .$type<import('@/lib/brand-kit').BrandPlatform[]>()
      .notNull(),
    scan: jsonb().$type<import('@/lib/brand-kit').BrandScan>(),
    postDraft:
      jsonb().$type<import('@/lib/campaign-posts').CampaignPostDraft>(),
    messages: jsonb()
      .$type<import('@/lib/brand-kit').BrandMessage[]>()
      .notNull()
      .default(sql`'[]'::jsonb`),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (campaign) => [index().on(campaign.userId, campaign.updatedAt)]
);

export const websiteCampaigns = pgTable(
  'website_campaigns',
  {
    title: text(),
    id: uuid().primaryKey().defaultRandom(),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    website: text().notNull(),
    scan: jsonb().$type<import('@/lib/campaign-media').WebsiteScan>().notNull(),
    ideaBoard: jsonb().$type<import('@/lib/campaign-ideas').IdeaBoard>(),
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (campaign) => [index().on(campaign.userId, campaign.updatedAt)]
);

export const campaignMedia = pgTable(
  'campaign_media',
  {
    campaignId: uuid()
      .notNull()
      .references(() => websiteCampaigns.id, { onDelete: 'cascade' }),
    card: text()
      .$type<import('@/lib/campaign-media').CampaignCardId>()
      .notNull(),
    kind: text()
      .$type<import('@/lib/campaign-media').CampaignMediaKind>()
      .notNull(),
    prompt: text().notNull(),
    status: text()
      .$type<'starting' | 'running' | 'done' | 'failed'>()
      .notNull(),
    token: uuid().notNull(),
    attempts: integer().notNull(),
    jobId: text(),
    url: text(),
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (post) => [uniqueIndex().on(post.campaignId, post.card)]
);

export const campaignIdeas = pgTable(
  'campaign_ideas',
  {
    id: uuid().primaryKey().defaultRandom(),
    campaignId: uuid()
      .notNull()
      .references(() => websiteCampaigns.id, { onDelete: 'cascade' }),
    idea: jsonb().$type<import('@/lib/campaign-ideas').PostIdea>().notNull(),
    platformDrafts: jsonb()
      .$type<
        Partial<
          Record<
            import('@/lib/campaign-ideas').Platform,
            import('@/lib/campaign-ideas').PlatformDraft
          >
        >
      >()
      .notNull()
      .default({}),
    dismissed: boolean().notNull().default(false),
    dismissedAt: timestamp({ withTimezone: true }),
    position: integer().notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (row) => [uniqueIndex().on(row.campaignId, row.position)]
);

export const campaignIdeaUsage = pgTable(
  'campaign_idea_usage',
  {
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    day: text().notNull(),
    count: integer().notNull(),
  },
  (row) => [primaryKey({ columns: [row.userId, row.day] })]
);

export const campaignInstagramPublications = pgTable(
  'campaign_instagram_publications',
  {
    ideaId: uuid()
      .primaryKey()
      .references(() => campaignIdeas.id, { onDelete: 'cascade' }),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    attemptId: uuid().notNull(),
    accountId: text().notNull(),
    username: text().notNull(),
    status: text()
      .$type<'preparing' | 'sending' | 'uncertain' | 'failed' | 'published'>()
      .notNull(),
    containerId: text(),
    mediaId: text(),
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (row) => [index().on(row.userId)]
);

export const campaignIdeaMedia = pgTable(
  'campaign_idea_media',
  {
    id: uuid().primaryKey().defaultRandom(),
    ideaId: uuid()
      .notNull()
      .references(() => campaignIdeas.id, { onDelete: 'cascade' }),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    poolId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    month: text().notNull(),
    cost: integer().notNull(),
    kind: text().$type<'image' | 'video'>().notNull(),
    slot: integer().notNull(),
    prompt: text().notNull(),
    status: text()
      .$type<'starting' | 'running' | 'done' | 'failed'>()
      .notNull(),
    artwork: jsonb().$type<{
      format: import('@/lib/campaign-ideas').IdeaFormat;
      kit: import('@/lib/campaign-ideas').IdeaKit;
      slides?: string[];
      cleanImage?: boolean;
    }>(),
    jobId: text(),
    url: text(),
    width: integer(),
    height: integer(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (row) => [
    index().on(row.ideaId, row.createdAt),
    uniqueIndex()
      .on(row.userId, row.kind, row.slot)
      .where(sql`status in ('starting','running')`),
    uniqueIndex()
      .on(row.ideaId)
      .where(sql`status in ('starting','running')`),
  ]
);

const bytes = customType<{ data: string }>({ dataType: () => 'bytea' });

export const brandAssets = pgTable(
  'brand_assets',
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    brandKitId: uuid()
      .notNull()
      .references(() => brandKits.id, { onDelete: 'cascade' }),
    mime: text().notNull(),
    content: bytes().notNull(),
  },
  (asset) => [index().on(asset.brandKitId)]
);

export const brandScanUsage = pgTable(
  'brand_scan_usage',
  {
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    day: text().notNull(),
    attempts: integer().notNull(),
  },
  (usage) => [primaryKey({ columns: [usage.userId, usage.day] })]
);

export const designShares = pgTable(
  'design_shares',
  {
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    chatId: text().notNull(),
    shareKey: uuid().notNull().unique().defaultRandom(),
    allowDownload: boolean().notNull().default(true),
  },
  (share) => [primaryKey({ columns: [share.userId, share.chatId] })]
);

export const designSchemeVersions = pgTable(
  'design_scheme_versions',
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    chatId: text().notNull(),
    anchor: integer().notNull(),
    base: text().notNull(),
    scheme: text().notNull(),
    fixesCss: text().notNull(),
    fonts: boolean().notNull().default(false),
    surfaces: boolean().notNull().default(false),
    automatic: boolean().notNull().default(false),
    manualHtml: text(),
    manualSummary: text(),
    manualImages: jsonb().$type<ManualImageAsset[]>(),
  },
  (version) => [
    index().on(version.userId, version.chatId, version.id),
    uniqueIndex('design_scheme_auto_once')
      .on(version.userId, version.chatId, version.anchor)
      .where(sql`${version.automatic}`),
  ]
);

export const designEditImageJobs = pgTable(
  'design_edit_image_jobs',
  {
    jobId: text().primaryKey(),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    chatId: text().notNull(),
    description: text().notNull(),
    url: text(),
  },
  (job) => [index().on(job.userId, job.chatId)]
);

export const designProjectThemes = pgTable(
  'design_project_themes',
  {
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    chatId: text().notNull(),
    scheme: text().notNull(),
    fonts: boolean().notNull(),
    surfaces: boolean().notNull(),
    since: integer().notNull(),
  },
  (theme) => [primaryKey({ columns: [theme.userId, theme.chatId] })]
);
