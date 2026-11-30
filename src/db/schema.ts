import {
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  uuid,
} from 'drizzle-orm/pg-core';

import { users } from '@/db/auth-users';
import type { ImagePlacement } from '@/lib/design-board';

export const designBoards = pgTable(
  'design_boards',
  {
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    chatId: text().notNull(),
    placements: jsonb().$type<ImagePlacement[]>().notNull(),
    revision: integer().notNull(),
  },
  (board) => [primaryKey({ columns: [board.userId, board.chatId] })]
);
