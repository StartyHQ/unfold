import {
  boolean,
  integer,
  index,
  jsonb,
  pgTable,
  primaryKey,
  text,
  uuid,
} from 'drizzle-orm/pg-core';

import { users } from '@/db/auth-users';
import type { ImagePlacement, SheetPlacement } from '@/lib/design-board';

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
  },
  (version) => [index().on(version.userId, version.chatId, version.id)]
);
