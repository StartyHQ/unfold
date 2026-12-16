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
          'Turn your business website into source-backed social post ideas, then generate images or videos one card at a time.',
      },
      { name: 'robots', content: 'noindex' },
    ],
  }),
  component: Outlet,
});
