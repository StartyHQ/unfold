import { createFileRoute } from '@tanstack/react-router';

import { presentationProjectsQuery } from '@/lib/studio-products.functions';

export const Route = createFileRoute('/studio/presentations')({
  loader: async ({ context }) => {
    if (context.viewer)
      await context.queryClient.prefetchQuery(
        presentationProjectsQuery(context.viewer.id)
      );
  },
  head: () => ({
    meta: [
      { title: 'Presentations | Unfold' },
      {
        name: 'description',
        content:
          'Start a presentation brief, choose a slide count, and find your slide deck projects in the Presentations area of your private Unfold Studio.',
      },
      { name: 'robots', content: 'noindex' },
    ],
  }),
  // The Studio layout selects the product and keeps the shared navigation around it.
  component: () => null,
});
