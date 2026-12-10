import { env } from '@/env';

function publicUrl(value: string) {
  const url = URL.parse(value);
  if (
    !url ||
    !['http:', 'https:'].includes(url.protocol) ||
    url.username ||
    url.password ||
    /(?:^|\.)modal\.host\.?$/i.test(url.hostname)
  )
    return null;
  return url.origin;
}

export function publicOrigin(request: Request) {
  const configured = publicUrl(env.STARTY_SITE_URL ?? '');
  if (configured) return configured;
  const received = new URL(request.url);
  if (
    !/^(?:localhost|127\.0\.0\.1|\[::1\])$/.test(received.hostname) &&
    publicUrl(received.origin)
  )
    return received.origin;

  const forwarded = request.headers.get('forwarded')?.split(',')[0] ?? '';
  const hasForwardedHost =
    request.headers.has('x-forwarded-host') ||
    /(?:^|;)\s*host=/i.test(forwarded);
  if (!hasForwardedHost && publicUrl(received.origin)) return received.origin;
  const host =
    request.headers.get('x-forwarded-host')?.split(',')[0]?.trim() ??
    /(?:^|;)\s*host="?([^";\s]+)"?/i.exec(forwarded)?.[1] ??
    request.headers.get('host')?.trim() ??
    '';
  const protocol =
    request.headers.get('x-forwarded-proto')?.split(',')[0]?.trim() ??
    /(?:^|;)\s*proto="?([^";\s]+)"?/i.exec(forwarded)?.[1] ??
    'https';
  return (
    (/^[a-z0-9.-]+(?::\d{1,5})?$/i.test(host) &&
    /^(?:http|https)$/.test(protocol)
      ? publicUrl(`${protocol}://${host}`)
      : null) ?? publicUrl(received.origin)
  );
}
