import { queryOptions } from '@tanstack/react-query';
import { createServerFn } from '@tanstack/react-start';

import { requireUser } from '@/lib/auth.server';
import {
  boardChatSchema,
  saveBoardSchema,
  type DesignBoard,
} from '@/lib/design-board';
import { readBoard, writeBoard } from '@/lib/design-board.server';

export const getDesignBoard = createServerFn({ method: 'GET' })
  .validator(boardChatSchema)
  .handler(async ({ data }) => {
    const user = await requireUser();
    return readBoard(user.id, data);
  });

export const saveDesignBoard = createServerFn({ method: 'POST' })
  .validator(saveBoardSchema)
  .handler(async ({ data }) => {
    const user = await requireUser();
    return writeBoard(
      user.id,
      data.chatId,
      data.revision,
      data.placements,
      data.sheet
    );
  });

export const designBoardQuery = (
  viewerId: string | undefined,
  chatId: string
) =>
  queryOptions({
    queryKey: ['design-board', viewerId, chatId],
    queryFn: async ({ client, queryKey }): Promise<DesignBoard> => {
      const board = await getDesignBoard({ data: chatId });
      const cached = client.getQueryData<DesignBoard>(queryKey);
      return cached && cached.revision > board.revision ? cached : board;
    },
    enabled: Boolean(viewerId),
  });
