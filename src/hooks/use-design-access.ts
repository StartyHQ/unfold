import { useQuery } from '@tanstack/react-query';
import { useRouteContext } from '@tanstack/react-router';
import { designAccessQuery } from '@/lib/design-plans.functions';

export function useDesignAccess() {
  const { viewer } = useRouteContext({ from: '__root__' });
  const query = useQuery({
    ...designAccessQuery(viewer?.id ?? ''),
    enabled: Boolean(viewer),
  });
  return {
    plan: query.data,
    paid: query.data === 'pro' || query.data === 'team',
  };
}
