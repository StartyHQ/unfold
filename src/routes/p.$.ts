import { createFileRoute } from '@tanstack/react-router';

// Open to everyone on purpose: only the frozen, published artifact is public.
export const Route = createFileRoute('/p/$')({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        const { servePublishedPage } =
          await import('@/lib/published-page.server');
        return servePublishedPage(request, params._splat);
      },
      HEAD: async ({ request, params }) => {
        const { servePublishedPage } =
          await import('@/lib/published-page.server');
        return servePublishedPage(request, params._splat);
      },
    },
  },
});
