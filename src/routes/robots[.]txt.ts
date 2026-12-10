import { createFileRoute } from '@tanstack/react-router';

export const Route = createFileRoute('/robots.txt')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const { publicOrigin } = await import('@/lib/public-origin.server');
        const origin = publicOrigin(request);
        return new Response(
          `User-agent: *\nAllow: /\n${origin ? `Sitemap: ${origin}/sitemap.xml\n` : ''}`,
          {
            headers: {
              'Content-Type': 'text/plain; charset=utf-8',
              Vary: 'X-Forwarded-Host, X-Forwarded-Proto, Forwarded',
            },
          }
        );
      },
    },
  },
});
