import { env } from '@/env';
import { siteSlug } from '@/lib/design-sites';
import { publicSite } from '@/lib/design-sites.server';

const sandbox =
  "sandbox allow-scripts allow-forms allow-popups allow-popups-to-escape-sandbox; default-src 'self' data: https:; style-src 'self' 'unsafe-inline' https:; script-src 'self' 'unsafe-inline' https:; img-src * data: blob:; frame-ancestors 'none'";
const cache = 'public, max-age=60, stale-while-revalidate=600';

function escapeHtml(value: string) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

const missingPage = `<!doctype html><html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex"><title>Site not found | Unfold</title>
<meta name="description" content="This Unfold site is no longer published or the address has changed.">
<link rel="icon" href="/favicon.svg">
<style>
:root{color-scheme:light dark}
body{min-height:100svh;margin:0;display:grid;place-items:center;font:1rem/1.6 system-ui,sans-serif;background:Canvas;color:CanvasText}
main{width:min(34rem,calc(100% - 3rem));padding-block:2rem}
h1{font-size:clamp(2.4rem,7vw,4rem);line-height:1;letter-spacing:-.045em;margin:.35em 0}
a{color:LinkText;display:inline-flex;align-items:center;min-height:44px}
</style></head>
<body><main><span>404</span><h1>Site not found</h1>
<p>This site hasn’t been published at this address, or it’s been taken offline.</p>
<a href="/">Go to Unfold</a></main></body></html>`;

const badge = `<aside aria-label="Site credit" style="all:revert!important;display:flex!important;justify-content:flex-end!important;padding:.8rem 1rem!important">
<a href="/" target="_blank" rel="noopener noreferrer" style="all:revert!important;display:inline-flex!important;align-items:center!important;min-height:44px!important;box-sizing:border-box!important;border:1px solid currentColor!important;border-radius:9999px!important;padding:.25rem .8rem!important;background:Canvas!important;color:CanvasText!important;font:600 .8rem/1 system-ui,sans-serif!important;text-decoration:none!important">Made with Unfold</a></aside>`;

export async function servePublishedPage(
  request: Request,
  path: string | undefined
) {
  const slug = siteSlug.safeParse(path);
  const site = slug.success ? await publicSite(slug.data) : null;
  const headers = new Headers({
    'Content-Type': 'text/html; charset=utf-8',
    'Content-Security-Policy': sandbox,
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Cache-Control': site?.html ? cache : 'no-store',
  });
  if (!site?.html || !slug.success) {
    headers.set('X-Robots-Tag', 'noindex');
    return new Response(request.method === 'HEAD' ? null : missingPage, {
      status: 404,
      headers,
    });
  }
  if (site.noindex) headers.set('X-Robots-Tag', 'noindex');
  if (request.method === 'HEAD') return new Response(null, { headers });

  const origin = new URL(request.url).origin;
  const canonical = escapeHtml(new URL(`/p/${slug.data}`, origin).href);
  const fallback = new URL('/favicon.svg', origin).href;
  const pinned = site.images[0]?.url;
  const socialImage = escapeHtml(pinned ?? env.STARTY_OG_IMAGE_URL ?? fallback);
  const favicon = escapeHtml(pinned ?? fallback);
  // Generated inline CSS may reference images that were never part of the
  // saved artboard. Only pinned files may load, not arbitrary remote media.
  const imageSources = [fallback, ...site.images.map(({ url }) => url)]
    .filter((url) => /^https?:\/\/[^\s;,]+$/.test(url))
    .map(escapeHtml)
    .join(' ');
  const metadata = `<meta http-equiv="Content-Security-Policy" content="img-src ${imageSources || "'none'"}">
<meta name="description" content="${escapeHtml(site.description)}">
${site.noindex ? '<meta name="robots" content="noindex">' : ''}
<link rel="canonical" href="${canonical}">
<link rel="icon" href="${favicon}">
<meta property="og:type" content="website">
<meta property="og:title" content="${escapeHtml(site.title)}">
<meta property="og:description" content="${escapeHtml(site.description)}">
<meta property="og:url" content="${canonical}">
<meta property="og:image" content="${socialImage}">`;
  const html = site.html
    .replace(
      '<meta name="viewport" content="width=device-width,initial-scale=1">',
      (tag) => `${tag}\n${metadata}`
    )
    .replace(/<\/body>\s*<\/html>\s*$/, () => `${badge}</body></html>`);
  return new Response(html, { headers });
}
