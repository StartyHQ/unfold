export const meterPath = '/api/site-metrics';

// Kept self-contained: published pages run this identical function inside
// their opaque sandbox, with only its exact script permitted by CSP.
export function installSiteMeter(
  doc: Document,
  outer: Window,
  url: string,
  grant: string
) {
  const nav = outer.navigator as Navigator & { globalPrivacyControl?: boolean };
  if (nav.doNotTrack === '1' || nav.globalPrivacyControl) return;
  const id = '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, (digit) =>
    (
      Number(digit) ^
      (outer.crypto.getRandomValues(new Uint8Array(1))[0]! &
        (15 >> (Number(digit) / 4)))
    ).toString(16)
  );
  const sections = [
    ...doc.querySelectorAll('body > :is(header, section, footer), main > *'),
  ].slice(0, 200);
  const actions = [...doc.querySelectorAll('a, button')]
    .filter((node) => !node.closest('unfold-badge'))
    .slice(0, 500);
  const clicks: Record<string, number> = {};
  const referrer = (() => {
    try {
      const here = new URL(url);
      const from = new URL(outer.document.referrer);
      return from.origin === here.origin ? '' : from.hostname;
    } catch {
      return '';
    }
  })();
  let sequence = 0;
  let visibleSince = 0;
  let active = 0;
  let depth = 0;
  let section = 0;
  let running = false;
  let started = false;
  let timer: number | undefined;

  const send = () => {
    if (!started) return;
    const scrolling = doc.scrollingElement;
    if (scrolling) {
      const visible = doc.defaultView?.innerHeight ?? scrolling.clientHeight;
      depth = Math.max(
        depth,
        Math.min(
          100,
          Math.round(
            (100 * (scrolling.scrollTop + visible)) /
              Math.max(1, scrolling.scrollHeight)
          )
        )
      );
      sections.forEach((node, index) => {
        const box = node.getBoundingClientRect();
        if (box.height && box.top < visible && box.bottom > 0)
          section = Math.max(section, index + 1);
      });
    }
    const seconds = Math.min(
      3600,
      Math.floor(
        (active + (running ? outer.performance.now() - visibleSince : 0)) / 1000
      )
    );
    if (sequence >= 1200) return;
    void outer
      .fetch(url, {
        method: 'POST',
        credentials: 'omit',
        mode: 'cors',
        referrerPolicy: 'no-referrer',
        headers: { 'Content-Type': 'text/plain' },
        keepalive: true,
        body: JSON.stringify({
          grant,
          id,
          sequence: sequence++,
          seconds,
          depth,
          section,
          clicks,
          referrer,
        }),
      })
      .catch(() => {});
  };
  const pause = () => {
    if (!running) return;
    active += outer.performance.now() - visibleSince;
    running = false;
    if (timer !== undefined) outer.clearInterval(timer);
    send();
  };
  const visibility = () => {
    if (outer.document.visibilityState !== 'visible') {
      pause();
      return;
    }
    if (running) return;
    started = true;
    running = true;
    visibleSince = outer.performance.now();
    send();
    timer = outer.setInterval(send, 5000);
  };
  const measure = () => {
    if (!running) return;
    const scrolling = doc.scrollingElement;
    if (!scrolling) return;
    const visible = doc.defaultView?.innerHeight ?? scrolling.clientHeight;
    depth = Math.max(
      depth,
      Math.min(
        100,
        Math.round(
          (100 * (scrolling.scrollTop + visible)) /
            Math.max(1, scrolling.scrollHeight)
        )
      )
    );
    sections.forEach((node, index) => {
      const box = node.getBoundingClientRect();
      if (box.height && box.top < visible && box.bottom > 0)
        section = Math.max(section, index + 1);
    });
  };
  let lastClick = 0;
  const click = (event: MouseEvent) => {
    if (!running || !event.isTrusted) return;
    const node = (event.target as Element | null)?.closest?.('a, button');
    const index = node ? actions.indexOf(node) : -1;
    if (index < 0 || !node) return;
    const key = `${node.localName === 'a' ? 'l' : 'b'}${index + 1}`;
    if (!(key in clicks) && Object.keys(clicks).length >= 30) return;
    clicks[key] = Math.min(100, (clicks[key] ?? 0) + 1);
    const now = outer.performance.now();
    if (now - lastClick > 250 || lastClick === 0) {
      lastClick = now;
      send();
    }
  };
  doc.addEventListener('click', click, true);
  doc.addEventListener('scroll', measure, { capture: true, passive: true });
  outer.document.addEventListener('visibilitychange', visibility);
  outer.addEventListener('pagehide', pause);
  outer.addEventListener('pageshow', visibility);
  const initial = outer.setTimeout(visibility, 0);
  return () => {
    outer.clearTimeout(initial);
    if (timer !== undefined) outer.clearInterval(timer);
    doc.removeEventListener('click', click, true);
    doc.removeEventListener('scroll', measure, true);
    outer.document.removeEventListener('visibilitychange', visibility);
    outer.removeEventListener('pagehide', pause);
    outer.removeEventListener('pageshow', visibility);
  };
}
