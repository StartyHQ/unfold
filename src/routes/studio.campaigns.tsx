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
          'Start from a website, an Unfold design, or your own logo and colours. Review and save brand kits in your private Campaigns library.',
      },
      { name: 'robots', content: 'noindex' },
    ],
  }),
  component: Outlet,
});
