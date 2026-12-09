import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type RefObject,
} from 'react';
import { cn } from 'cn';
import { Button } from '@/components/ui/button';
import { errorMessage } from '@/lib/public-error';
import {
  analyzeDesign,
  fontPairOf,
  previewOnDocument,
  suggestSchemes,
  transitionDocument,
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
  /** Save the theme as a new version. No AI call, no credits. `fonts`: the scheme's font pair was applied too. */
  onApply: (
    scheme: string,
    fixesCss: string,
    fonts: boolean
  ) => Promise<() => void>;
  className?: string;
};

type Shown = {
  id: string;
  doc: Document;
  fonts: boolean;
  restore: PreviewHandle;
  removeEscape: () => void;
};

const FONTS_KEY = 'unfold-schemes:fonts';
const FONTS_CHANGED = 'unfold-themes-fonts-changed';
let fontsFallback = true;

function subscribeFonts(onChange: () => void) {
  window.addEventListener('storage', onChange);
  window.addEventListener(FONTS_CHANGED, onChange);
  return () => {
    window.removeEventListener('storage', onChange);
    window.removeEventListener(FONTS_CHANGED, onChange);
  };
}

function readFontsPref() {
  try {
    return window.localStorage.getItem(FONTS_KEY) !== 'off';
  } catch {
    return fontsFallback;
  }
}

const defaultFonts = () => true;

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
  const withFonts = useSyncExternalStore(
    subscribeFonts,
    readFontsPref,
    defaultFonts
  );
  const handle = useRef<Shown | null>(null);
  // Where the design is heading. The wipe runs the real swap a frame later, so
  // transition callbacks check this instead of the arguments they closed over.
  const target = useRef<{ id: string; doc: Document; fonts: boolean } | null>(
    null
  );
  const pending = useRef<Promise<Shown | null>>(Promise.resolve(null));
  const applying = useRef(false);
  const pointer = useRef('mouse');
  const keep = useRef<{ html: string; version: string } | null>(null);

  const clear = useCallback(() => {
    handle.current?.restore();
    handle.current?.removeEscape();
    handle.current = null;
  }, []);

  /** Instant revert: version changes and unmount, when nothing should animate. */
  const stopNow = useCallback(() => {
    const doc = target.current?.doc ?? handle.current?.doc;
    target.current = null;
    if (doc) void transitionDocument(doc, clear, { effect: 'none' });
    else clear();
  }, [clear]);

  /** Fades the design back to how it was. */
  const stop = useCallback(() => {
    if (keep.current) return;
    const incoming = target.current;
    target.current = null;
    setPreviewed(null);
    const shown = handle.current;
    if (!shown) {
      if (incoming)
        void transitionDocument(incoming.doc, clear, { effect: 'none' });
      return;
    }
    void transitionDocument(
      shown.doc,
      () => {
        if (target.current) return; // another card took over; its wipe clears this one
        clear();
      },
      { effect: 'fade' }
    );
  }, [clear]);

  useEffect(() => {
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') stop();
    };
    window.addEventListener('keydown', escape);
    return () => {
      window.removeEventListener('keydown', escape);
      stopNow();
    };
  }, [stop, stopNow]);

  useLayoutEffect(() => {
    const frame = frameRef.current;
    if (!frame) return;
    function loaded() {
      // The outgoing document is no longer visible. Until this load event it
      // retains the scheme, even if React has already switched version labels.
      keep.current = null;
      stopNow();
      setPreviewed(null);
    }
    if (
      keep.current &&
      keep.current.version !== versionId &&
      keep.current.html === frameHtml
    ) {
      // The saved version can serialize identically (e.g. nothing to recolour).
      keep.current = null;
      stopNow();
    }
    frame.addEventListener('load', loaded);
    return () => frame.removeEventListener('load', loaded);
  }, [stopNow, frameHtml, frameRef, versionId]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 6000);
    return () => clearTimeout(t);
  }, [toast]);

  /**
   * Wipes the scheme in over whatever the design shows now. Resolves, once the
   * wipe has finished, with what is on screen (null if something else won).
   * A different Fonts setting re-runs it even for the same card.
   */
  const preview = useCallback(
    (
      s: ColorScheme,
      touch = false,
      fonts = withFonts
    ): Promise<Shown | null> => {
      if (busy || keep.current) return Promise.resolve(null);
      const doc = frameRef.current?.contentDocument;
      if (!doc?.body || doc.URL !== 'about:srcdoc')
        return Promise.resolve(null);
      setPreviewed({ versionId, id: s.id, touch });
      if (
        target.current?.id === s.id &&
        target.current.doc === doc &&
        target.current.fonts === fonts
      )
        return pending.current;
      const request = { id: s.id, doc, fonts };
      target.current = request;
      const run = transitionDocument(doc, () => {
        if (target.current !== request) return;
        clear();
        try {
          const escape = (event: KeyboardEvent) => {
            if (event.key === 'Escape') stop();
          };
          const restore = previewOnDocument(doc, s, analysis, { fonts });
          doc.addEventListener('keydown', escape);
          handle.current = {
            id: s.id,
            doc,
            fonts,
            restore,
            removeEscape: () => doc.removeEventListener('keydown', escape),
          };
        } catch {
          target.current = null;
          setPreviewed(null);
          setToast({ text: 'Could not preview this theme. Try again.' });
        }
      });
      pending.current = run.then(() =>
        target.current === request ? handle.current : null
      );
      return pending.current;
    },
    [analysis, busy, clear, frameRef, stop, versionId, withFonts]
  );

  const apply = useCallback(
    async (s: ColorScheme) => {
      if (busy || keep.current || applying.current) return;
      applying.current = true;
      try {
        const showing = preview(s); // starts (or joins) the wipe
        // Hold the preview from here: leaving the card mid-wipe must not cancel the click.
        keep.current = { html: frameHtml, version: versionId };
        setBusy(true);
        const shown = await showing;
        if (!shown) {
          keep.current = null;
          return;
        }
        try {
          const undo = await onApply(s.id, shown.restore.fixesCss, shown.fonts);
          setToast({ text: `${s.name} applied as a new version.`, undo });
        } catch (err) {
          keep.current = null;
          stop();
          setToast({ text: errorMessage(err) });
        }
      } finally {
        setBusy(false);
        applying.current = false;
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

  const toggleFonts = () => {
    const next = !withFonts;
    fontsFallback = next;
    try {
      window.localStorage.setItem(FONTS_KEY, next ? 'on' : 'off');
    } catch {
      /* private mode: the choice lasts for this page only */
    }
    window.dispatchEvent(new Event(FONTS_CHANGED));
    // Re-show the card being previewed with or without its fonts.
    const showing = picks.find((p) => p.id === target.current?.id);
    if (showing) void preview(showing, Boolean(pinned), next);
  };

  const onCardClick = (s: ColorScheme, keyboard: boolean) => {
    // Touch has no hover: first tap previews, second tap on the same card applies.
    if (!keyboard && pointer.current === 'touch' && pinned !== s.id) {
      void preview(s, true);
      return;
    }
    void apply(s);
  };

  return (
    <section
      className={cn('unfold-schemes', className)}
      aria-label="Themes"
      aria-busy={busy || undefined}
      onPointerDown={
        (e) => e.stopPropagation() /* don't start a canvas pan/select */
      }
    >
      <div className="unfold-schemes__head">
        <b>Themes</b>
        <span className="unfold-schemes__free">Free</span>
        <span
          className="unfold-schemes__hint"
          data-pinned={pinned ? '' : undefined}
          role="status"
        >
          {busy
            ? 'Saving theme…'
            : pinned
              ? 'Tap again to apply'
              : 'Hover to preview, click to apply'}
        </span>
        <Button
          size="sm"
          variant="outline"
          className="unfold-schemes__toggle ml-auto"
          aria-pressed={withFonts}
          title={
            withFonts
              ? 'Themes change colours and fonts'
              : 'Themes change colours only'
          }
          disabled={busy}
          onClick={toggleFonts}
        >
          <span aria-hidden="true">Aa</span> Fonts
        </Button>
        {pinned && !busy ? (
          <Button size="sm" variant="outline" onClick={stop}>
            Cancel
          </Button>
        ) : (
          <Button size="sm" variant="outline" onClick={more} loading={busy}>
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
          const pair = withFonts ? fontPairOf(s) : null;
          return (
            <button
              key={s.id}
              type="button"
              className="unfold-scheme"
              aria-pressed={active === s.id}
              aria-label={`${s.name} theme, ${s.mode}${pair ? `, ${pair.name} fonts` : ''}`}
              aria-disabled={busy || undefined}
              style={
                {
                  '--s-bg': s.bg,
                  '--s-ink': s.ink,
                  '--s-accent': s.accent,
                  '--s-muted': muted,
                  '--s-line': line,
                  '--s-heading': pair?.heading,
                  '--s-body': pair?.body,
                } as CSSProperties
              }
              onPointerDown={(e) => {
                pointer.current = e.pointerType;
              }}
              onPointerEnter={(e) => {
                if (e.pointerType === 'mouse' && !pinned) void preview(s);
              }}
              onPointerLeave={(e) => {
                if (e.pointerType === 'mouse' && !pinned) stop();
              }}
              onFocus={(e) => {
                if (
                  e.currentTarget.matches(':focus-visible') ||
                  pointer.current !== 'touch'
                )
                  void preview(s);
              }}
              onBlur={() => {
                if (!pinned) stop();
              }}
              onClick={(e) => onCardClick(s, e.detail === 0)}
            >
              <span className="unfold-scheme__card">
                <span className="unfold-scheme__aa">
                  Aa
                  <small>
                    {pair?.name ?? (s.mode === 'dark' ? 'Dark' : 'Light')}
                  </small>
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
