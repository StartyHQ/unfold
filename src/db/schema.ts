import {
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  uuid,
} from 'drizzle-orm/pg-core';

import { users } from '@/db/auth-users';
import type { CanvasPoint, ImagePlacement } from '@/lib/design-board';

export const designBoards = pgTable(
  'design_boards',
  {
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    chatId: text().notNull(),
    placements: jsonb().$type<ImagePlacement[]>().notNull(),
    sheet: jsonb().$type<CanvasPoint>(),
    revision: integer().notNull(),
  },
  (board) => [primaryKey({ columns: [board.userId, board.chatId] })]
);
