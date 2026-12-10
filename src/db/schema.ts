import {
  boolean,
  date,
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
  },
  (project) => [primaryKey({ columns: [project.userId, project.chatId] })]
);

export const designShares = pgTable(
  'design_shares',
  {
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    chatId: text().notNull(),
    shareKey: uuid().notNull().unique().defaultRandom(),
  },
  (share) => [primaryKey({ columns: [share.userId, share.chatId] })]
);

export const designSites = pgTable(
  'design_sites',
  {
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    chatId: text().notNull(),
    slug: text().notNull().unique(),
    title: text().notNull(),
    description: text().notNull(),
    noindex: boolean().notNull(),
    html: text(),
    version: text().notNull(),
    images: jsonb()
      .$type<{ source: string; url: string; fileId: string }[]>()
      .notNull(),
    revision: uuid().notNull(),
    publishedAt: timestamp({ withTimezone: true }),
  },
  (site) => [primaryKey({ columns: [site.userId, site.chatId] })]
);

// One bounded snapshot per navigation; successive pings update it in place.
export const siteEvents = pgTable(
  'site_events',
  {
    id: uuid().primaryKey(),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    chatId: text().notNull(),
    kind: text().$type<'share' | 'site'>().notNull(),
    surface: text().notNull(),
    day: date().notNull(),
    visitor: text().notNull(),
    referrer: text().notNull(),
    device: text().notNull(),
    sequence: integer().notNull(),
    seconds: integer().notNull(),
    depth: integer().notNull(),
    section: integer().notNull(),
    clicks: jsonb().$type<Record<string, number>>().notNull(),
  },
  (event) => [
    index().on(event.userId, event.chatId, event.kind, event.day),
    index().on(event.day),
  ]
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
