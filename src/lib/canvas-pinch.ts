import type { CanvasPoint } from '@/lib/design-board';

type TouchPair = { center: CanvasPoint; distance: number };
export type StartCanvasPinch = (
  first: TouchPair
) => ((next: TouchPair) => void) | undefined;

export function pinchCamera(
  first: TouchPair,
  next: TouchPair,
  view: { point: CanvasPoint; zoom: number },
  minZoom = 0.1
) {
  const zoom = Math.min(
    4,
    Math.max(minZoom, (view.zoom * next.distance) / first.distance)
  );
  const ratio = zoom / view.zoom;
  return {
    zoom,
    point: {
      x: next.center.x - (first.center.x - view.point.x) * ratio,
      y: next.center.y - (first.center.y - view.point.y) * ratio,
    },
  };
}

// Observe touches rather than capturing a single pointer: the HTML inside the
// sheet keeps its native one-finger scrolling, even in nested scroll areas.
export function listenCanvasPinch(
  surface: GlobalEventHandlers,
  map: (touch: Touch) => CanvasPoint,
  start: StartCanvasPinch,
  accepts: (touch: Touch) => boolean = () => true
) {
  let update: ReturnType<StartCanvasPinch>;
  let fingers: [number, number] | undefined;
  let claimed = false;
  let suppressClick = false;

  function pair(touches: TouchList) {
    if (!fingers) return;
    const [a, b] = fingers.map((id) =>
      Array.from(touches).find((touch) => touch.identifier === id)
    );
    if (!a || !b) return;
    const p = map(a);
    const q = map(b);
    return {
      center: { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 },
      distance: Math.max(1, Math.hypot(p.x - q.x, p.y - q.y)),
    };
  }

  function down(event: TouchEvent) {
    if (event.touches.length === 1) suppressClick = false;
    if (!claimed && event.touches.length === 2) {
      const [a, b] = Array.from(event.touches);
      if (!a || !b || !accepts(a) || !accepts(b)) return;
      fingers = [a.identifier, b.identifier];
      const first = pair(event.touches);
      update = first && start(first);
      claimed = suppressClick = Boolean(update);
    }
    if (claimed && event.cancelable) event.preventDefault();
  }
  function move(event: TouchEvent) {
    if (!claimed) return;
    if (event.cancelable) event.preventDefault();
    const next = pair(event.touches);
    if (next) update?.(next);
  }
  function end(event: TouchEvent) {
    if (!claimed) return;
    if (event.cancelable) event.preventDefault();
    if (!pair(event.touches)) update = undefined;
    if (!event.touches.length) {
      claimed = false;
      fingers = undefined;
    }
  }
  function click(event: MouseEvent) {
    if (!suppressClick || !event.detail) return;
    suppressClick = false;
    event.preventDefault();
    event.stopImmediatePropagation();
  }
  function mouseDown(event: PointerEvent) {
    if (event.pointerType === 'mouse') suppressClick = false;
  }

  const capture = { capture: true };
  const options = { ...capture, passive: false };
  surface.addEventListener('touchstart', down, options);
  surface.addEventListener('touchmove', move, options);
  surface.addEventListener('touchend', end, options);
  surface.addEventListener('touchcancel', end, options);
  surface.addEventListener('click', click, capture);
  surface.addEventListener('pointerdown', mouseDown, capture);
  return () => {
    surface.removeEventListener('touchstart', down, capture);
    surface.removeEventListener('touchmove', move, capture);
    surface.removeEventListener('touchend', end, capture);
    surface.removeEventListener('touchcancel', end, capture);
    surface.removeEventListener('click', click, capture);
    surface.removeEventListener('pointerdown', mouseDown, capture);
  };
}
