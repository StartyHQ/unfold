import { Pause, Play } from 'lucide-react';
import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent,
  type ReactNode,
} from 'react';
import { Button } from '@/components/ui/button';
import type { StudioProduct } from '@/lib/products';
import { designs, type Design } from './designs';
import './studio-drift.css';

const picture = (name: string) => `/studio-drift/${name}.webp`;
const SAVED = 'unfold-home-paused';

function path([, width, , corner, x, y, far, near, turn, tilt, start]: Design) {
  return {
    width,
    borderRadius: corner,
    '--drift-start': `${start}s`,
    '--drift-sway': x < 0 ? '-48px' : '48px',
    '--x': `${x}px`,
    '--y': `${y}px`,
    '--far': `${far}px`,
    '--near': `${near}px`,
    '--turn': `${turn}deg`,
    '--tilt': `${tilt}deg`,
  } as CSSProperties;
}

/** The top of studio home: the box, with finished designs drifting around it. */
export function StudioDrift({
  product,
  header,
  children,
}: {
  product: StudioProduct['id'];
  header: ReactNode;
  children: ReactNode;
}) {
  const hero = useRef<HTMLElement>(null);
  const [ready, setReady] = useState(false);
  const [paused, setPaused] = useState(false);
  const [away, setAway] = useState(false);
  const set = designs[product];

  // The box comes first. Pictures start only once the page has settled.
  useEffect(() => {
    const restore = window.requestAnimationFrame(() => {
      try {
        setPaused(localStorage.getItem(SAVED) === '1');
      } catch {
        // Private windows can refuse storage. Start moving.
      }
    });
    const start = window.setTimeout(() => setReady(true), 300);
    const rest = window.setTimeout(() => {
      for (const design of Object.values(designs).flat())
        new Image().src = picture(design[0]);
    }, 5000);
    return () => {
      window.cancelAnimationFrame(restore);
      window.clearTimeout(start);
      window.clearTimeout(rest);
    };
  }, []);

  // Nothing moves while the browser tab is hidden or home is scrolled past.
  useEffect(() => {
    const node = hero.current;
    if (!node) return;
    let seen = true;
    const update = () => setAway(document.hidden || !seen);
    const watch = new IntersectionObserver(([entry]) => {
      seen = entry?.isIntersecting ?? true;
      update();
    });
    watch.observe(node);
    document.addEventListener('visibilitychange', update);
    return () => {
      watch.disconnect();
      document.removeEventListener('visibilitychange', update);
    };
  }, []);

  function lean(event: PointerEvent<HTMLElement>) {
    if (event.pointerType !== 'mouse' || paused || away) return;
    const node = event.currentTarget;
    const box = node.getBoundingClientRect();
    const x = (event.clientX - box.left) / box.width - 0.5;
    const y = (event.clientY - box.top) / box.height - 0.5;
    node.style.setProperty('--mx', x.toFixed(3));
    node.style.setProperty('--my', y.toFixed(3));
  }

  function toggle() {
    const next = !paused;
    setPaused(next);
    try {
      localStorage.setItem(SAVED, next ? '1' : '0');
    } catch {
      // The choice still holds until the page is reloaded.
    }
  }

  return (
    <section
      ref={hero}
      className="drift-hero"
      data-still={paused || away || undefined}
      onPointerMove={lean}
    >
      <div className="drift-header">{header}</div>
      {ready && (
        <div className="drift-layer" aria-hidden>
          <div className="drift-field">
            <div key={product} className="drift-set">
              {set.map((design) => (
                <img
                  key={design[0]}
                  className="drift-design"
                  src={picture(design[0])}
                  width={design[1]}
                  height={design[2]}
                  alt=""
                  decoding="async"
                  draggable={false}
                  style={path(design)}
                />
              ))}
            </div>
          </div>
        </div>
      )}
      <div className="drift-content">{children}</div>
      <div className="drift-row" aria-hidden>
        {ready && (
          <div key={product} className="drift-run">
            {[...set, ...set].map((design, index) => (
              <img
                key={index}
                src={picture(design[0])}
                width={design[1]}
                height={design[2]}
                alt=""
                decoding="async"
                draggable={false}
              />
            ))}
          </div>
        )}
      </div>
      <Button
        className="drift-pause"
        variant="ghost"
        size="icon-xl"
        aria-label="Pause the moving designs"
        aria-pressed={paused}
        onClick={toggle}
      >
        {paused ? <Play /> : <Pause />}
      </Button>
    </section>
  );
}
