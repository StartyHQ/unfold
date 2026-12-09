import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type RefObject,
} from 'react';
import { cn } from 'cn';
import { Button } from '@/components/ui/button';
import { errorMessage } from '@/lib/public-error';
import {
  analyzeDesign,
  previewOnDocument,
  suggestSchemes,
  type ColorScheme,
  type PreviewHandle,
} from '@/lib/color-schemes';

type Props = {
  /** Original HTML, before preview sanitization or image embedding. */
  html: string;
  frameHtml: string;
  versionId: string;
  /** The live design iframe (needs sandbox="allow-same-origin", which Unfold already sets). */
  frameRef: RefObject<HTMLIFrameElement | null>;
  /** Project or design id: keeps the suggestions stable for this design. */
  seed: string;
  /** Save the recoloured HTML as a new version. No AI call, no credits. */
  onApply: (scheme: string, fixesCss: string) => Promise<() => void>;
  className?: string;
};

const hex = (n: number) => Math.round(n).toString(16).padStart(2, '0');
function mix(a: string, b: string, t: number) {
  const p = (h: string) =>
    [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const x = p(a),
    y = p(b);
  return '#' + x.map((v, i) => hex(v + ((y[i] ?? v) - v) * t)).join('');
}

export function ColorSchemeStrip({
  html,
  frameHtml,
  versionId,
  frameRef,
  seed,
  onApply,
  className,
}: Props) {
  const analysis = useMemo(() => analyzeDesign(html), [html]);
  const first = useMemo(
    () => suggestSchemes(analysis, { seed }),
    [analysis, seed]
  );
  const [moreSet, setMoreSet] = useState<{
    versionId: string;
    round: number;
    picks: ColorScheme[];
  }>();
  const picks = moreSet?.versionId === versionId ? moreSet.picks : first;
  const [previewed, setPreviewed] = useState<{
    versionId: string;
    id: string;
    touch: boolean;
  } | null>(null);
  const current = previewed?.versionId === versionId ? previewed : null;
  const active = current?.id;
  const pinned = current?.touch ? current.id : null;
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<{
    text: string;
    undo?: () => void;
  } | null>(null);
  const handle = useRef<{
    id: string;
    doc: Document;
    restore: PreviewHandle;
    removeEscape: () => void;
  } | null>(null);
  const pointer = useRef('mouse');
  const keep = useRef<{ html: string; version: string } | null>(null);

  const clear = useCallback(() => {
    handle.current?.restore();
    handle.current?.removeEscape();
    handle.current = null;
  }, []);

  const stop = useCallback(() => {
    if (keep.current) return;
    clear();
    setPreviewed(null);
  }, [clear]);

  useEffect(() => {
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') stop();
    };
    window.addEventListener('keydown', escape);
    return () => {
      window.removeEventListener('keydown', escape);
      clear();
    };
  }, [clear, stop]);

  useLayoutEffect(() => {
    const frame = frameRef.current;
    if (!frame) return;
    function loaded() {
      // The outgoing document is no longer visible. Until this load event it
      // retains the scheme, even if React has already switched version labels.
      keep.current = null;
      clear();
      setPreviewed(null);
    }
    if (
      keep.current &&
      keep.current.version !== versionId &&
      keep.current.html === frameHtml
    ) {
      // The saved version can serialize identically (e.g. nothing to recolour).
      keep.current = null;
      clear();
    }
    frame.addEventListener('load', loaded);
    return () => frame.removeEventListener('load', loaded);
  }, [clear, frameHtml, frameRef, versionId]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 6000);
    return () => clearTimeout(t);
  }, [toast]);

  const preview = useCallback(
    (s: ColorScheme, touch = false) => {
      if (busy || keep.current) return;
      const doc = frameRef.current?.contentDocument;
      if (!doc?.body || doc.URL !== 'about:srcdoc') return;
      if (handle.current?.id === s.id && handle.current.doc === doc) {
        setPreviewed({ versionId, id: s.id, touch });
        return handle.current;
      }
      clear();
      try {
        const escape = (event: KeyboardEvent) => {
          if (event.key === 'Escape') stop();
        };
        const restore = previewOnDocument(doc, s, analysis);
        doc.addEventListener('keydown', escape);
        const next = {
          id: s.id,
          doc,
          restore,
          removeEscape: () => doc.removeEventListener('keydown', escape),
        };
        handle.current = next;
        setPreviewed({ versionId, id: s.id, touch });
        return next;
      } catch {
        setPreviewed(null);
        setToast({ text: 'Could not preview this colour scheme. Try again.' });
      }
    },
    [analysis, busy, clear, frameRef, stop, versionId]
  );

  const apply = useCallback(
    async (s: ColorScheme) => {
      if (busy || keep.current) return;
      const shown = preview(s);
      if (!shown) return;
      keep.current = { html: frameHtml, version: versionId };
      setBusy(true);
      try {
        const undo = await onApply(s.id, shown.restore.fixesCss);
        setToast({ text: `${s.name} applied as a new version.`, undo });
      } catch (err) {
        keep.current = null;
        stop();
        setToast({ text: errorMessage(err) });
      } finally {
        setBusy(false);
      }
    },
    [busy, frameHtml, onApply, preview, stop, versionId]
  );

  const more = () => {
    stop();
    if (keep.current) return;
    const round = (moreSet?.versionId === versionId ? moreSet.round : 0) + 1;
    setMoreSet({
      versionId,
      round,
      picks: suggestSchemes(analysis, {
        seed,
        round,
        exclude: picks.map((p) => p.id),
      }),
    });
  };

  const onCardClick = (s: ColorScheme, keyboard: boolean) => {
    // Touch has no hover: first tap previews, second tap on the same card applies.
    if (!keyboard && pointer.current === 'touch' && pinned !== s.id) {
      preview(s, true);
      return;
    }
    void apply(s);
  };

  return (
    <section
      className={cn('unfold-schemes', className)}
      aria-label="Colour schemes"
      aria-busy={busy || undefined}
      onPointerDown={
        (e) => e.stopPropagation() /* don't start a canvas pan/select */
      }
    >
      <div className="unfold-schemes__head">
        <b>Colour schemes</b>
        <span className="unfold-schemes__free">Free</span>
        <span
          className="unfold-schemes__hint"
          data-pinned={pinned ? '' : undefined}
          role="status"
        >
          {busy
            ? 'Saving scheme…'
            : pinned
              ? 'Tap again to apply'
              : 'Hover to preview, click to apply'}
        </span>
        {pinned && !busy ? (
          <Button
            size="sm"
            variant="outline"
            className="ml-auto"
            onClick={stop}
          >
            Cancel
          </Button>
        ) : (
          <Button
            size="sm"
            variant="outline"
            className="ml-auto"
            onClick={more}
            loading={busy}
          >
            <span aria-hidden="true">↻</span> More
          </Button>
        )}
      </div>

      <div
        className="unfold-schemes__list"
        data-active={active ? '' : undefined}
      >
        {picks.map((s) => {
          const muted = mix(s.bg, s.ink, 0.55);
          const line = mix(s.bg, s.ink, 0.12);
          return (
            <button
              key={s.id}
              type="button"
              className="unfold-scheme"
              aria-pressed={active === s.id}
              aria-label={`${s.name} colour scheme, ${s.mode}`}
              aria-disabled={busy || undefined}
              style={
                {
                  '--s-bg': s.bg,
                  '--s-ink': s.ink,
                  '--s-accent': s.accent,
                  '--s-muted': muted,
                  '--s-line': line,
                } as CSSProperties
              }
              onPointerDown={(e) => {
                pointer.current = e.pointerType;
              }}
              onPointerEnter={(e) => {
                if (e.pointerType === 'mouse' && !pinned) preview(s);
              }}
              onPointerLeave={(e) => {
                if (e.pointerType === 'mouse' && !pinned) stop();
              }}
              onFocus={(e) => {
                if (
                  e.currentTarget.matches(':focus-visible') ||
                  pointer.current !== 'touch'
                )
                  preview(s);
              }}
              onBlur={() => {
                if (!pinned) stop();
              }}
              onClick={(e) => onCardClick(s, e.detail === 0)}
            >
              <span className="unfold-scheme__card">
                <span className="unfold-scheme__aa">
                  Aa<small>{s.mode === 'dark' ? 'Dark' : 'Light'}</small>
                </span>
                <span className="unfold-scheme__lines" aria-hidden="true">
                  <i />
                  <i />
                  <i />
                </span>
                <span className="unfold-scheme__btn" aria-hidden="true" />
                <span className="unfold-scheme__dots" aria-hidden="true">
                  {[s.bg, muted, s.ink, s.accent].map((c, i) => (
                    <span key={i} style={{ '--c': c } as CSSProperties} />
                  ))}
                </span>
              </span>
              <span className="unfold-scheme__name">
                {s.name}
                <em>{s.mode}</em>
              </span>
            </button>
          );
        })}
      </div>

      <div className="unfold-schemes__toast" aria-live="polite">
        {toast && (
          <>
            {toast.text}
            {toast.undo && (
              <button
                type="button"
                onClick={() => {
                  stop();
                  setToast(null);
                  toast.undo?.();
                }}
              >
                Undo
              </button>
            )}
          </>
        )}
      </div>
    </section>
  );
}
