import {
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  uuid,
} from 'drizzle-orm/pg-core';

import { users } from '@/db/auth-users';
import type { ImagePlacement, SheetPlacement } from '@/lib/design-board';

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
