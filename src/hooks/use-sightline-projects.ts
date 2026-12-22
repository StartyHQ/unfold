import { useQuery } from '@tanstack/react-query';
import { useRouteContext } from '@tanstack/react-router';

import { myChats } from '@/lib/chats.functions';

export function useSightlineProjects(enabled = true) {
  const { viewer } = useRouteContext({ from: '__root__' });
  return useQuery({
    queryKey: ['chats', 'conversational_agent', viewer?.id ?? null],
    queryFn: () => myChats({ data: { agent: 'conversational_agent' } }),
    enabled: enabled && Boolean(viewer),
    retry: 1,
  });
}
