import { useCallback, useRef, useState } from 'react';
import type { UIEvent } from 'react';

export function useConversationFollow() {
  const thread = useRef<HTMLDivElement>(null);
  const pinned = useRef(true);
  const [away, setAway] = useState(false);
  const content = useCallback((inner: HTMLDivElement | null) => {
    if (!inner) return;
    const viewport = inner.parentElement;
    const observer = new ResizeObserver(() => {
      if (pinned.current && viewport?.clientHeight)
        viewport.scrollTop = viewport.scrollHeight;
    });
    observer.observe(inner);
    if (viewport) observer.observe(viewport);
    return () => observer.disconnect();
  }, []);
  const follow = () => {
    pinned.current = true;
    setAway(false);
  };
  return {
    thread,
    content,
    away,
    follow,
    onScroll: (e: UIEvent<HTMLDivElement>) => {
      const el = e.currentTarget;
      if (!el.clientHeight) return;
      pinned.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
      setAway(!pinned.current);
    },
    toBottom: () => {
      follow();
      if (thread.current)
        thread.current.scrollTop = thread.current.scrollHeight;
    },
  };
}
