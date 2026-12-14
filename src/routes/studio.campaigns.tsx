import { createFileRoute, Outlet } from '@tanstack/react-router';
import { campaignsQuery } from '@/lib/campaigns.functions';

export const Route = createFileRoute('/studio/campaigns')({
  loader: async ({ context, location }) => {
    if (
      context.viewer &&
      location.pathname.replace(/\/$/, '') === '/studio/campaigns'
    )
      await context.queryClient.prefetchQuery(
        campaignsQuery(context.viewer.id)
      );
  },
  head: () => ({
    meta: [
      { title: 'Campaigns | Unfold' },
      {
        name: 'description',
        content:
          'Start a private campaign from your website and approve a post prompt, or build a reusable brand kit from a design or logo.',
      },
      { name: 'robots', content: 'noindex' },
    ],
  }),
  component: Outlet,
});
