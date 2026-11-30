import {
  useMutation,
  useMutationState,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { useEffect } from 'react';

import { toast } from '@/components/ui/toast';
import { saveBoardSchema, type BoardEdit } from '@/lib/design-board';
import {
  designBoardQuery,
  saveDesignBoard,
} from '@/lib/design-board.functions';
import { errorMessage, PublicError } from '@/lib/public-error';

export function useDesignArrangement(
  viewerId: string | undefined,
  chatId: string
) {
  const client = useQueryClient();
  const options = designBoardQuery(viewerId, chatId);
  const { queryKey } = options;
  const query = useQuery(options);
  const mutationKey = [...queryKey, 'edit'];
  const pending = useMutationState({
    filters: { mutationKey, exact: true, status: 'pending' },
    select: (mutation) => mutation.state.variables as BoardEdit,
  });

  const save = useMutation({
    mutationKey,
    // Serialize edits across mounts (for example when changing versions).
    scope: { id: JSON.stringify(mutationKey) },
    mutationFn: async (edit: BoardEdit) => {
      await client.cancelQueries({ queryKey, exact: true });
      let base = client.getQueryData(queryKey);
      if (!base)
        throw new PublicError('Reopen the design to load its arrangement.');
      for (let attempt = 0; attempt < 4; attempt++) {
        const next = edit(base);
        if (next === base) return;
        const data = saveBoardSchema.parse({ ...next, chatId });
        const result = await saveDesignBoard({ data });
        await client.cancelQueries({ queryKey, exact: true });
        base =
          client.setQueryData(queryKey, (cached) =>
            cached && cached.revision > result.board.revision
              ? cached
              : result.board
          ) ?? result.board;
        if (!result.conflict) return;
        // Reapply just this edit to the newer arrangement, not the old snapshot.
      }
      throw new PublicError(
        'The arrangement is still changing in another tab. Please try the move again.'
      );
    },
    onError: (error) =>
      toast.add({
        title: 'Couldn’t save the canvas change',
        description: errorMessage(error),
        type: 'error',
      }),
  });

  const saving = pending.length > 0 || save.isPending;
  useEffect(() => {
    if (!saving) return;
    function warn(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = '';
    }
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [saving]);

  return {
    query,
    arrangement:
      query.data && pending.reduce((board, edit) => edit(board), query.data),
    saving,
    saved: save.isSuccess,
    edit: save.mutate,
  };
}
