import { createFileRoute } from '@tanstack/react-router';

const pages = ['/'];

export const Route = createFileRoute('/sitemap.xml')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const { publicOrigin } = await import('@/lib/public-origin.server');
        const origin = publicOrigin(request);
        const urls = (origin ? pages : [])
          .map((path) => `  <url><loc>${origin}${path}</loc></url>`)
          .join('\n');
        return new Response(
          `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`,
          {
            headers: {
              'Content-Type': 'application/xml',
              Vary: 'X-Forwarded-Host, X-Forwarded-Proto, Forwarded',
            },
          }
        );
      },
    },
  },
});
