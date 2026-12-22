import { createFileRoute, redirect } from '@tanstack/react-router';

export const Route = createFileRoute('/my-plan')({
  validateSearch: (search): { session_id?: string } =>
    typeof search.session_id === 'string' &&
    /^cs_[a-zA-Z0-9_]{1,220}$/.test(search.session_id)
      ? { session_id: search.session_id }
      : {},
  beforeLoad: ({ search, location }) => {
    throw redirect({
      to: '/settings',
      search,
      hash: location.hash || undefined,
      replace: true,
    });
  },
});
