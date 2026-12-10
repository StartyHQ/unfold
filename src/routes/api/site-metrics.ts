import { createFileRoute } from '@tanstack/react-router';

export const Route = createFileRoute('/api/site-metrics')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { publicOrigin } = await import('@/lib/public-origin.server');
        const origin = request.headers.get('origin');
        if (!origin || (origin !== 'null' && origin !== publicOrigin(request)))
          return new Response(null, { status: 403 });
        const { recordSiteMetrics } = await import('@/lib/site-metrics.server');
        await recordSiteMetrics(request).catch(() => {});
        return new Response(null, {
          status: 204,
          headers: {
            'Access-Control-Allow-Origin': 'null',
            'Cache-Control': 'no-store',
          },
        });
      },
    },
  },
});
