import { Buffer } from 'node:buffer';
import { connect } from 'cloudflare:sockets';
import ipaddr from 'ipaddr.js';
import robotsParser from 'robots-parser';

import { PublicError } from '@/lib/public-error';

const bot = 'Unfold-BrandScan';
const failure = (reason: string) => new PublicError(reason);
const blocked = () =>
  new PublicError('Brand scans can only reach public HTTPS websites.');
const timeout = () =>
  failure(
    'The scan timed out. Try again or use a different public page you’re allowed to scan.'
  );
const pageError = () =>
  failure('The website sent an incomplete or unsupported response.');
const tooBig = () =>
  failure(
    'The website sent a page or file that was too large to scan. Try a smaller page, such as About.'
  );
const dnsError = () =>
  failure(
    'The scan couldn’t look up the website’s address. Check the URL and try again.'
  );

const isChallenge = (headers: Headers) =>
  headers.get('cf-mitigated')?.toLowerCase() === 'challenge';

function accessError(reply: Reply, checkingRobots: boolean) {
  if (isChallenge(reply.headers))
    return failure(
      checkingRobots
        ? 'The site requires a browser security check even for robots.txt, so Unfold can’t confirm permission to scan it.'
        : 'This page requires a browser security check that Unfold’s scanner can’t complete. Try another public page on the site that doesn’t require the check.'
    );
  if (reply.status >= 200 && reply.status < 300) return null;
  if (checkingRobots)
    return failure(
      'The website didn’t allow Unfold to read its robots.txt rules, so the scan stopped.'
    );
  if (reply.status === 401 || reply.status === 403)
    return failure(
      'The website denied access to the scanner. Try a public page that doesn’t require sign-in or block automated readers.'
    );
  if (reply.status === 404 || reply.status === 410)
    return failure(
      'The website couldn’t find this page. Check the URL or try its homepage.'
    );
  if (reply.status === 429)
    return failure(
      'The website is limiting requests. Wait a little before retrying.'
    );
  if (reply.status >= 500)
    return failure(
      'The website returned a server error. Try again later or use another public page.'
    );
  return pageError();
}

export function scanUrl(input: string | URL, base?: URL) {
  let url: URL;
  try {
    url = new URL(input, base);
  } catch {
    throw blocked();
  }
  if (
    url.protocol !== 'https:' ||
    url.username ||
    url.password ||
    url.port ||
    url.href.length > 2000
  )
    throw blocked();
  url.hash = '';
  url.hostname = url.hostname.replace(/\.$/, '');
  const hostname = url.hostname.replace(/^\[|\]$/g, '');
  if (ipaddr.isValid(hostname)) {
    if (ipaddr.process(hostname).range() !== 'unicast') throw blocked();
  } else if (
    !hostname.includes('.') ||
    !/^[a-z\d.-]+$/i.test(hostname) ||
    /(?:^|\.)(?:local|localhost|internal|test|home\.arpa|onion|invalid)$/i.test(
      hostname
    )
  ) {
    throw blocked();
  }
  return url;
}

export function sameSite(a: URL, b: URL) {
  return a.hostname.replace(/^www\./, '') === b.hostname.replace(/^www\./, '');
}

async function publicAddress(url: URL, signal: AbortSignal) {
  const host = url.hostname.replace(/^\[|\]$/g, '');
  if (ipaddr.isValid(host)) return host;
  const addresses = (
    await Promise.all(
      [1, 28].map(async (type) => {
        const query = new URL('https://cloudflare-dns.com/dns-query');
        query.searchParams.set('name', host);
        query.searchParams.set('type', String(type));
        const response = await fetch(query, {
          headers: { Accept: 'application/dns-json' },
          signal,
          redirect: 'manual',
        });
        if (!response.ok) throw dnsError();
        const result = await response.json<{
          Status: number;
          Answer?: { type: number; data: string }[];
        }>();
        if (result.Status !== 0 && result.Status !== 3) throw dnsError();
        return (result.Answer ?? [])
          .filter((record) => record.type === type)
          .map(({ data }) => data);
      })
    ).catch(() => {
      throw dnsError();
    })
  ).flat();
  if (
    addresses.some(
      (ip) => !ipaddr.isValid(ip) || ipaddr.process(ip).range() !== 'unicast'
    )
  )
    throw blocked();
  if (!addresses[0]) throw dnsError();
  return addresses[0];
}

type Reply = { status: number; headers: Headers; bytes: Buffer };

function unchunk(body: Buffer, limit: number) {
  const pieces: Buffer[] = [];
  let total = 0;
  let cursor = 0;
  while (cursor < body.length) {
    const end = body.indexOf('\r\n', cursor);
    if (end < 0 || end - cursor > 128) throw pageError();
    const descriptor = body.toString('ascii', cursor, end).split(';')[0] ?? '';
    if (!/^[a-f\d]{1,8}$/i.test(descriptor)) throw pageError();
    const count = Number.parseInt(descriptor, 16);
    cursor = end + 2;
    if (!count) return Buffer.concat(pieces, total);
    total += count;
    if (total > limit) throw tooBig();
    if (body.toString('ascii', cursor + count, cursor + count + 2) !== '\r\n')
      throw pageError();
    pieces.push(body.subarray(cursor, cursor + count));
    cursor += count + 2;
  }
  throw pageError();
}

// Use the vetted numeric address for the actual socket, never a second DNS lookup.
// Keep the original hostname for SNI and certificate verification.
async function request(
  url: URL,
  address: string,
  signal: AbortSignal,
  limit: number
): Promise<Reply> {
  const name = url.hostname.replace(/^\[|\]$/g, '');
  if (signal.aborted) throw timeout();
  const raw = connect(
    { hostname: address, port: 443 },
    { secureTransport: 'starttls', allowHalfOpen: false }
  );
  let socket: Socket = raw;
  const close = () => {
    void socket.close().catch(() => {});
  };
  signal.addEventListener('abort', close, { once: true });
  void raw.closed.catch(() => {});
  try {
    socket = raw.startTls({ expectedServerHostname: name });
    void socket.closed.catch(() => {});
    const outgoing = socket.writable.getWriter();
    await outgoing.write(
      new TextEncoder().encode(
        `GET ${url.pathname}${url.search} HTTP/1.1\r\nHost: ${url.host}\r\nUser-Agent: ${bot}\r\nAccept: */*\r\nAccept-Encoding: identity\r\nConnection: close\r\n\r\n`
      )
    );
    outgoing.releaseLock();
    const reader = socket.readable.getReader();
    let head = Buffer.alloc(0);
    const chunks: Buffer[] = [];
    let size = 0;
    let header: { status: number; headers: Headers } | undefined;
    function finish() {
      if (!header) throw pageError();
      const { status, headers } = header;
      const body = Buffer.concat(chunks, size);
      const transfer = headers.get('transfer-encoding');
      const length = headers.get('content-length');
      const bytes =
        status >= 300 || isChallenge(headers)
          ? Buffer.alloc(0)
          : transfer === 'chunked'
            ? unchunk(body, limit)
            : !transfer &&
                body.length <= limit &&
                (length === null || Number(length) === body.length)
              ? body
              : null;
      if (!bytes) throw pageError();
      return { status, headers, bytes };
    }
    while (!signal.aborted) {
      const incoming = await reader.read();
      if (incoming.done) return finish();
      let part = Buffer.from(incoming.value as Uint8Array);
      if (!header) {
        head = Buffer.concat([head, part]);
        const boundary = head.indexOf('\r\n\r\n');
        if (boundary < 0) {
          if (head.length > 32768) throw tooBig();
          continue;
        }
        if (boundary > 32768) throw tooBig();
        const [line, ...fields] = head
          .toString('latin1', 0, boundary)
          .split('\r\n');
        const match = /^HTTP\/1\.[01] ([2-5]\d\d)(?: |$)/.exec(line ?? '');
        if (!match) throw pageError();
        const headers = new Headers();
        for (const field of fields) {
          const colon = field.indexOf(':');
          if (colon <= 0) throw pageError();
          headers.append(field.slice(0, colon), field.slice(colon + 1));
        }
        header = { status: Number(match[1]), headers };
        if (header.status >= 300 || isChallenge(headers)) return finish();
        const length = headers.get('content-length');
        if (length !== null && !/^\d+$/.test(length)) throw pageError();
        if (length !== null && Number(length) > limit) throw tooBig();
        if (!['identity', null].includes(headers.get('content-encoding')))
          throw failure(
            'The website sent a compressed response the scanner can’t read. Try another public page.'
          );
        part = head.subarray(boundary + 4);
        head = Buffer.alloc(0);
      }
      size += part.length;
      if (size > limit + 65536) throw tooBig();
      chunks.push(part);
      if (
        !header.headers.has('transfer-encoding') &&
        header.headers.has('content-length') &&
        size >= Number(header.headers.get('content-length'))
      )
        return finish();
    }
    throw timeout();
  } finally {
    signal.removeEventListener('abort', close);
    close();
  }
}

export function brandNetwork(root: URL, whole: AbortSignal) {
  const policies = new Map<string, Promise<ReturnType<typeof robotsParser>>>();
  async function follow(
    start: URL,
    limit: number,
    signal: AbortSignal,
    robots: boolean,
    scope: boolean
  ) {
    let current = start;
    for (let hop = 0; hop <= 5; hop++) {
      current = scanUrl(current);
      const address = await publicAddress(current, signal);
      if (scope && !sameSite(current, root))
        throw new PublicError(
          'The website redirects to a different domain. Enter that site directly if you may use it.'
        );
      if (
        robots &&
        !(await policy(current, signal)).isAllowed(current.href, bot)
      )
        throw failure(
          'The website’s robots.txt rules do not allow this page to be scanned.'
        );
      const response = await request(current, address, signal, limit).catch(
        (error: unknown) => {
          if (signal.aborted || error instanceof PublicError) throw error;
          throw failure(
            robots
              ? 'Unfold couldn’t open a secure connection to this page. Try again or use another public page.'
              : 'Unfold couldn’t open a secure connection to read this site’s robots.txt rules, so the scan stopped before reading the page.'
          );
        }
      );
      if (isChallenge(response.headers)) return { ...response, url: current };
      if (![301, 302, 303, 307, 308].includes(response.status))
        return { ...response, url: current };
      const target = response.headers.get('location');
      if (!target) throw pageError();
      current = scanUrl(target, current);
    }
    throw new PublicError('The website redirected too many times.');
  }
  function policy(url: URL, signal: AbortSignal) {
    const existing = policies.get(url.origin);
    if (existing) return existing;
    const file = new URL('/robots.txt', url);
    const pending = follow(file, 512000, signal, false, false).then((reply) => {
      if (
        !isChallenge(reply.headers) &&
        (reply.status === 404 || reply.status === 410)
      )
        return robotsParser(file.href, '');
      const error = accessError(reply, true);
      if (error) throw error;
      if (/(?:html|json|xml)/i.test(reply.headers.get('content-type') ?? ''))
        throw failure(
          'The site didn’t return readable robots.txt rules, so the scan stopped.'
        );
      return robotsParser(file.href, reply.bytes.toString('utf8'));
    });
    policies.set(url.origin, pending);
    return pending;
  }
  return {
    async read(url: URL, kind: 'page' | 'asset' | 'css' | 'sitemap') {
      const limit =
        kind === 'page' ? 3_000_000 : kind === 'css' ? 500_000 : 1_250_000;
      const signal = AbortSignal.any([whole, AbortSignal.timeout(10_000)]);
      try {
        const reply = await follow(
          url,
          limit,
          signal,
          true,
          kind === 'page' || kind === 'sitemap'
        );
        const error = accessError(reply, false);
        if (error) throw error;
        return reply;
      } catch (error) {
        if (signal.aborted) throw timeout();
        if (error instanceof PublicError) throw error;
        throw pageError();
      }
    },
  };
}
