import { env } from '@/env';
import { parseHTML } from 'linkedom';
import { siteSlug } from '@/lib/design-sites';
import { publicSite } from '@/lib/design-sites.server';
import { publicOrigin } from '@/lib/public-origin.server';
import { metricsGrant, publishedMeter } from '@/lib/site-metrics.server';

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

const badge = `<unfold-badge style="all:initial!important;position:fixed!important;right:12px!important;bottom:12px!important;z-index:2147483647!important;display:inline-flex!important;width:auto!important;height:auto!important;padding:6px 10px!important;border-radius:999px!important;font:600 12px/1 system-ui,sans-serif!important;background:#14161a!important;color:#fff!important;box-shadow:0 2px 8px #0003!important"><template shadowrootmode="open"><a href="/" target="_blank" rel="noopener noreferrer" style="all:initial!important;position:static!important;display:inline-flex!important;width:auto!important;height:auto!important;padding:0!important;border-radius:999px!important;font:600 12px/1 system-ui,sans-serif!important;background:#14161a!important;color:#fff!important;box-shadow:none!important;cursor:pointer!important">Made with Unfold</a></template></unfold-badge>`;

function pageDescription(html: string, description: string) {
  if (description.trim()) return description.trim();
  const { document } = parseHTML(html);
  return (
    Array.from(document.body.querySelectorAll('p'))
      .map((p) => (p.textContent ?? '').replace(/\s+/g, ' ').trim())
      .find(Boolean)
      ?.slice(0, 160)
      .trimEnd() ?? ''
  );
}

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
    'Cache-Control': site?.html
      ? request.headers.has('cookie')
        ? 'private, no-store'
        : cache
      : 'no-store',
    Vary: 'Cookie, DNT, Sec-GPC, CF-IPCountry, X-Forwarded-Host, X-Forwarded-Proto, Forwarded',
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

  const origin = publicOrigin(request);
  const grant = origin
    ? await metricsGrant(request, 'site', slug.data, site).catch(() => null)
    : null;
  const meter = origin && grant ? await publishedMeter(origin, grant) : null;
  const canonical = origin ? escapeHtml(`${origin}/p/${slug.data}`) : '';
  const fallback = origin ? `${origin}/favicon.svg` : '';
  const pinned = site.images[0]?.url;
  const socialImage = escapeHtml(pinned ?? env.STARTY_OG_IMAGE_URL ?? fallback);
  const favicon = escapeHtml(pinned ?? (fallback || '/favicon.svg'));
  const description = escapeHtml(pageDescription(site.html, site.description));
  // Generated inline CSS may reference images that were never part of the
  // saved artboard. Only pinned files may load, not arbitrary remote media.
  const imageSources = [fallback, ...site.images.map(({ url }) => url)]
    .filter((url) => /^https?:\/\/[^\s;,]+$/.test(url))
    .map(escapeHtml)
    .join(' ');
  const metadata = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; img-src ${imageSources || "'none'"}${meter ? `; script-src 'sha256-${meter.hash}'; connect-src ${escapeHtml(meter.endpoint)}` : ''}">
${description ? `<meta name="description" content="${description}">` : ''}
${site.noindex ? '<meta name="robots" content="noindex">' : ''}
${canonical ? `<link rel="canonical" href="${canonical}">` : ''}
<link rel="icon" href="${favicon}">
<meta property="og:type" content="website">
<meta property="og:title" content="${escapeHtml(site.title)}">
${description ? `<meta property="og:description" content="${description}">` : ''}
${canonical ? `<meta property="og:url" content="${canonical}">` : ''}
${socialImage ? `<meta property="og:image" content="${socialImage}">` : ''}
<meta name="twitter:card" content="summary_large_image">`;
  const html = site.html
    .replace(
      /<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src https:; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">/,
      ''
    )
    .replace(
      '<meta name="viewport" content="width=device-width,initial-scale=1">',
      (tag) => `${tag}\n${metadata}`
    )
    .replace(
      /<\/body>\s*<\/html>\s*$/,
      () =>
        `${meter ? `<script>${meter.script}</script>` : ''}${badge}</body></html>`
    );
  return new Response(html, { headers });
}
