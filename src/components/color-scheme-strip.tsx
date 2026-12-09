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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { errorMessage } from '@/lib/public-error';
import {
  FONT_PAIRS,
  SURFACES,
  analyzeDesign,
  designAccent,
  fontPairOf,
  makeScheme,
  previewOnDocument,
  schemeFromId,
  suggestSchemes,
  surfaceOf,
  transitionDocument,
  type ColorScheme,
  type DesignAnalysis,
  type PreviewHandle,
  type ThemeLook,
} from '@/lib/color-schemes';

/** A theme as saved for a project: scheme id (built-in or custom-…) plus what it applies. */
export type ProjectTheme = { scheme: string } & ThemeLook;

type Props = {
  /** Original HTML, before preview sanitization or image embedding. */
  html: string;
  frameHtml: string;
  versionId: string;
  /** The live design iframe (needs sandbox="allow-same-origin", which Unfold already sets). */
  frameRef: RefObject<HTMLIFrameElement | null>;
  /** Project or design id: keeps the suggestions stable for this design. */
  seed: string;
  /** Save the theme as a new version. No AI call, no credits. */
  onApply: (
    scheme: string,
    fixesCss: string,
    fonts: boolean,
    surfaces: boolean,
    automatic: boolean
  ) => Promise<() => void>;
  /** The theme of the version on screen, when it is a theme version. */
  currentTheme?: ProjectTheme | null;
  /** The theme every new version of this project gets. */
  projectTheme?: ProjectTheme | null;
  /** The theme new projects start with. */
  defaultTheme?: ProjectTheme | null;
  onProjectTheme?: (theme: ProjectTheme | null) => Promise<void>;
  onDefaultTheme?: (theme: ProjectTheme | null) => Promise<void>;
  /** True when the version on screen is a new AI version that should get the project theme. */
  autoApply?: boolean;
  hidden?: boolean;
  viewportWidth: number;
  viewportHeight: number;
  className?: string;
};

type Shown = {
  id: string;
  doc: Document;
  look: ThemeLook;
  restore: PreviewHandle;
  removeEscape: () => void;
};

type BrandDraft = {
  accent: string;
  mode: 'light' | 'dark';
  fonts: string;
  surface: string;
};

/* ------------------------------------------------------------ preferences */

const FONTS_KEY = 'unfold-schemes:fonts';
const SURFACES_KEY = 'unfold-schemes:surfaces';
const BRANDS_KEY = 'unfold-schemes:brands';
const PREFS_CHANGED = 'unfold-themes-prefs-changed';
const memoryPrefs: Record<string, string> = {};

function subscribePrefs(onChange: () => void) {
  window.addEventListener('storage', onChange);
  window.addEventListener(PREFS_CHANGED, onChange);
  return () => {
    window.removeEventListener('storage', onChange);
    window.removeEventListener(PREFS_CHANGED, onChange);
  };
}

function readPref(key: string) {
  try {
    return window.localStorage.getItem(key) ?? memoryPrefs[key] ?? null;
  } catch {
    return memoryPrefs[key] ?? null;
  }
}

function writePref(key: string, value: string) {
  memoryPrefs[key] = value;
  try {
    window.localStorage.setItem(key, value);
  } catch {
    /* private mode: the choice lasts for this page only */
  }
  window.dispatchEvent(new Event(PREFS_CHANGED));
}

function usePrefOn(key: string) {
  return useSyncExternalStore(
    subscribePrefs,
    () => readPref(key) !== 'off',
    () => true
  );
}

/** Saved brand theme ids, newest first. */
function useBrands() {
  const raw = useSyncExternalStore(
    subscribePrefs,
    () => readPref(BRANDS_KEY) ?? '',
    () => ''
  );
  return useMemo(
    () => raw.split(',').filter((id) => id && schemeFromId(id)),
    [raw]
  );
}

const brandFonts = [
  { value: 'none', label: 'Keep fonts' },
  ...FONT_PAIRS.map(({ id, name }) => ({ value: id, label: `${name} fonts` })),
];
const brandShapes = [
  { value: 'none', label: 'Keep shapes' },
  ...SURFACES.map(({ id, name }) => ({ value: id, label: `${name} shapes` })),
];

function BrandSelect({
  label,
  items,
  value,
  onChange,
  disabled,
}: {
  label: string;
  items: { value: string; label: string }[];
  value: string;
  onChange: (value: string) => void;
  disabled: boolean;
}) {
  return (
    <Select
      items={items}
      value={value}
      disabled={disabled}
      onValueChange={(next) => next && onChange(next)}
    >
      <SelectTrigger size="sm" aria-label={label}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {items.map((item) => (
          <SelectItem key={item.value} value={item.value}>
            {item.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

/* ---------------------------------------------------------------- helpers */

const hex = (n: number) => Math.round(n).toString(16).padStart(2, '0');
function mix(a: string, b: string, t: number) {
  const p = (h: string) =>
    [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const x = p(a),
    y = p(b);
  return '#' + x.map((v, i) => hex(v + ((y[i] ?? v) - v) * t)).join('');
}

const HEX6 = /^#?([0-9a-f]{6})$/i;

function draftOf(s: ColorScheme): BrandDraft {
  return {
    accent: s.brand ?? s.accent,
    mode: s.mode,
    fonts: typeof s.fonts === 'string' ? s.fonts : 'none',
    surface: typeof s.surface === 'string' ? s.surface : 'none',
  };
}

/* ---------------------------------------------------------- mini previews */

/**
 * The user's own design, shrunk into a card and shown in the card's theme.
 * Loads the design once per version; switching scheme or toggles only re-runs
 * the (millisecond) recolour on the copy that is already there.
 */
function MiniPreview({
  html,
  scheme,
  analysis,
  fonts,
  surfaces,
  designWidth,
  designHeight,
}: {
  html: string;
  scheme: ColorScheme;
  analysis: DesignAnalysis;
  fonts: boolean;
  surfaces: boolean;
  designWidth: number;
  designHeight: number;
}) {
  const box = useRef<HTMLSpanElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const [width, setWidth] = useState(0);
  const [loaded, setLoaded] = useState<string | null>(null);
  const [themed, setThemed] = useState<string | null>(null);

  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => setWidth(el.clientWidth);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const key = `${html.length}:${scheme.id}:${fonts}:${surfaces}`;
  useEffect(() => {
    const doc = frame.current?.contentDocument;
    if (loaded !== html || !doc?.body) return;
    let restore: PreviewHandle | null = null;
    try {
      restore = previewOnDocument(doc, scheme, analysis, { fonts, surfaces });
    } catch {
      // Keep the swatch card if the embedded document cannot be styled.
    }
    const request = requestAnimationFrame(() =>
      setThemed(restore ? key : null)
    );
    return () => {
      cancelAnimationFrame(request);
      restore?.();
    };
  }, [analysis, fonts, html, key, loaded, scheme, surfaces]);

  const scale = width / designWidth;
  return (
    <span
      ref={box}
      className="unfold-scheme__mini"
      data-ready={themed === key && loaded === html ? '' : undefined}
      aria-hidden="true"
      inert
    >
      {scale > 0 && (
        <iframe
          ref={frame}
          title={`${scheme.name} design thumbnail`}
          srcDoc={html}
          sandbox="allow-same-origin"
          referrerPolicy="no-referrer"
          tabIndex={-1}
          scrolling="no"
          onLoad={() => setLoaded(html)}
          style={{
            width: designWidth,
            height: designHeight,
            transform: `scale(${scale})`,
          }}
        />
      )}
    </span>
  );
}

/* ------------------------------------------------------------------ strip */

export function ColorSchemeStrip({
  html,
  frameHtml,
  versionId,
  frameRef,
  seed,
  onApply,
  currentTheme,
  projectTheme,
  defaultTheme,
  onProjectTheme,
  onDefaultTheme,
  autoApply,
  hidden,
  viewportWidth,
  viewportHeight,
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
  const suggestions = moreSet?.versionId === versionId ? moreSet.picks : first;
  const brands = useBrands();
  const currentScheme = currentTheme ? schemeFromId(currentTheme.scheme) : null;
  const brandCard = brands[0]
    ? schemeFromId(brands[0])
    : currentScheme?.custom
      ? currentScheme
      : null;
  const picks = brandCard
    ? [brandCard, ...suggestions.filter((p) => p.id !== brandCard.id)].slice(
        0,
        3
      )
    : suggestions;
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
    retry?: boolean;
  } | null>(null);
  const withFonts = usePrefOn(FONTS_KEY);
  const withSurfaces = usePrefOn(SURFACES_KEY);
  const [brand, setBrand] = useState<BrandDraft | null>(null);
  const [hexText, setHexText] = useState('');
  const validHex = HEX6.test(hexText.trim());
  const brandScheme = useMemo(
    () => (brand ? makeScheme(brand) : null),
    [brand]
  );
  const [minis, setMinis] = useState(false);
  const section = useRef<HTMLElement>(null);
  const handle = useRef<Shown | null>(null);
  // Where the design is heading. The wipe runs the real swap a frame later, so
  // transition callbacks check this instead of the arguments they closed over.
  const target = useRef<({ id: string; doc: Document } & ThemeLook) | null>(
    null
  );
  const pending = useRef<Promise<Shown | null>>(Promise.resolve(null));
  const applying = useRef(false);
  const pointer = useRef('mouse');
  const keep = useRef<{ html: string; version: string } | null>(null);
  const autoDone = useRef<string | null>(null);
  const [autoAttempt, setAutoAttempt] = useState(0);
  const savingPreference = useRef(false);
  const [preferencePending, setPreferencePending] = useState(false);

  /** Built-in themes follow the Fonts / Shapes toggles; brand themes carry their own choices. */
  const lookOf = useCallback(
    (s: ColorScheme): ThemeLook =>
      s.custom
        ? { fonts: Boolean(s.fonts), surfaces: Boolean(s.surface) }
        : { fonts: withFonts, surfaces: withSurfaces },
    [withFonts, withSurfaces]
  );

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
      if (event.key === 'Escape') {
        setBrand(null);
        stop();
      }
    };
    window.addEventListener('keydown', escape);
    return () => {
      window.removeEventListener('keydown', escape);
      stopNow();
    };
  }, [stop, stopNow]);

  useLayoutEffect(() => {
    if (!hidden || keep.current) return;
    stopNow();
    const id = requestAnimationFrame(() => {
      setPreviewed(null);
      setBrand(null);
    });
    return () => cancelAnimationFrame(id);
  }, [hidden, stopNow]);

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

  // Mini previews load a copy of the design per card: only once the strip is on
  // screen and the browser is idle, so they never slow the canvas down.
  useEffect(() => {
    const el = section.current;
    if (!el || minis || hidden) return;
    let cancel = () => {};
    const io = new IntersectionObserver((entries) => {
      if (!entries.some((e) => e.isIntersecting)) return;
      io.disconnect();
      if (typeof window.requestIdleCallback === 'function') {
        const id = window.requestIdleCallback(() => setMinis(true), {
          timeout: 1500,
        });
        cancel = () => window.cancelIdleCallback(id);
      } else {
        const id = setTimeout(() => setMinis(true), 200);
        cancel = () => clearTimeout(id);
      }
    });
    io.observe(el);
    return () => {
      io.disconnect();
      cancel();
    };
  }, [hidden, minis]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 6000);
    return () => clearTimeout(t);
  }, [toast]);

  /**
   * Wipes the scheme in over whatever the design shows now. Resolves, once the
   * transition has finished, with what is on screen (null if something else won).
   * A different look (Fonts / Shapes) re-runs it even for the same card.
   */
  const preview = useCallback(
    (
      s: ColorScheme,
      {
        touch = false,
        look = lookOf(s),
        effect = 'wipe',
      }: {
        touch?: boolean;
        look?: ThemeLook;
        effect?: 'wipe' | 'fade' | 'none';
      } = {}
    ): Promise<Shown | null> => {
      if (busy || keep.current) return Promise.resolve(null);
      const doc = frameRef.current?.contentDocument;
      if (!doc?.body || doc.URL !== 'about:srcdoc')
        return Promise.resolve(null);
      setPreviewed({ versionId, id: s.id, touch });
      const t = target.current;
      if (
        t?.id === s.id &&
        t.doc === doc &&
        t.fonts === look.fonts &&
        t.surfaces === look.surfaces
      )
        return pending.current;
      const request = { id: s.id, doc, ...look };
      target.current = request;
      const run = transitionDocument(
        doc,
        () => {
          if (target.current !== request) return;
          clear();
          try {
            const escape = (event: KeyboardEvent) => {
              if (event.key === 'Escape') {
                setBrand(null);
                stop();
              }
            };
            const restore = previewOnDocument(doc, s, analysis, look);
            doc.addEventListener('keydown', escape);
            handle.current = {
              id: s.id,
              doc,
              look,
              restore,
              removeEscape: () => doc.removeEventListener('keydown', escape),
            };
          } catch {
            target.current = null;
            setPreviewed(null);
            setToast({ text: 'Could not preview this theme. Try again.' });
          }
        },
        { effect }
      );
      pending.current = run.then(() =>
        target.current === request ? handle.current : null
      );
      return pending.current;
    },
    [analysis, busy, clear, frameRef, lookOf, stop, versionId]
  );

  const apply = useCallback(
    async (
      s: ColorScheme,
      { auto = false, look }: { auto?: boolean; look?: ThemeLook } = {}
    ) => {
      if (busy || keep.current || applying.current || savingPreference.current)
        return;
      applying.current = true;
      try {
        const showing = preview(s, { look: look ?? lookOf(s) }); // starts (or joins) the wipe
        // Hold the preview from here: leaving the card mid-wipe must not cancel the click.
        keep.current = { html: frameHtml, version: versionId };
        setBusy(true);
        const shown = await showing;
        if (!shown) {
          keep.current = null;
          if (auto)
            setToast({
              text: 'Could not preview the project theme.',
              retry: true,
            });
          return;
        }
        try {
          const undo = await onApply(
            s.id,
            shown.restore.fixesCss,
            shown.look.fonts,
            shown.look.surfaces,
            auto
          );
          setBrand(null);
          setToast({
            text: auto
              ? `Project theme ${s.name} applied to this version.`
              : `${s.name} applied as a new version.`,
            undo,
          });
        } catch (err) {
          keep.current = null;
          stop();
          setToast({ text: errorMessage(err), retry: auto });
        }
      } finally {
        setBusy(false);
        applying.current = false;
      }
    },
    [busy, frameHtml, lookOf, onApply, preview, stop, versionId]
  );

  // A new AI version in a project with a theme: put the theme on it once the
  // frame shows that version.
  useEffect(() => {
    if (
      !autoApply ||
      !projectTheme ||
      busy ||
      preferencePending ||
      autoDone.current === versionId
    )
      return;
    const s = schemeFromId(projectTheme.scheme);
    const frame = frameRef.current;
    if (!s || !frame) return;
    const look = { fonts: projectTheme.fonts, surfaces: projectTheme.surfaces };
    const run = () => {
      const doc = frame.contentDocument;
      if (
        autoDone.current === versionId ||
        !doc?.body ||
        doc.URL !== 'about:srcdoc' ||
        doc.readyState !== 'complete' ||
        frame.getAttribute('srcdoc') !== frameHtml
      )
        return;
      autoDone.current = versionId;
      void apply(s, { auto: true, look });
    };
    const timer = window.setTimeout(run, 400);
    frame.addEventListener('load', run);
    return () => {
      window.clearTimeout(timer);
      frame.removeEventListener('load', run);
    };
  }, [
    apply,
    autoApply,
    autoAttempt,
    busy,
    frameHtml,
    frameRef,
    preferencePending,
    projectTheme,
    versionId,
  ]);

  // Brand panel: the design follows the draft as it changes.
  const brandShown = useRef(false);
  useEffect(() => {
    if (!brandScheme || hidden) {
      brandShown.current = false;
      return;
    }
    const t = window.setTimeout(() => {
      void preview(brandScheme, {
        effect: brandShown.current ? 'fade' : 'wipe',
      });
      brandShown.current = true;
    }, 140);
    return () => window.clearTimeout(t);
  }, [brandScheme, hidden, preview]);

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

  const toggle = (key: string, on: boolean) => {
    writePref(key, on ? 'off' : 'on');
    // Re-show the card being previewed with its new look.
    const showing = picks.find((p) => p.id === target.current?.id);
    if (showing && !showing.custom)
      void preview(showing, {
        touch: Boolean(pinned),
        look: {
          fonts: key === FONTS_KEY ? !on : withFonts,
          surfaces: key === SURFACES_KEY ? !on : withSurfaces,
        },
      });
  };

  const openBrand = () => {
    if (brand) {
      setBrand(null);
      stop();
      return;
    }
    const primaryBrand = getComputedStyle(document.documentElement)
      .getPropertyValue('--design-brand-start')
      .trim();
    const draft = brandCard
      ? draftOf(brandCard)
      : {
          accent: designAccent(analysis) ?? primaryBrand,
          mode: analysis.mode,
          fonts: 'none',
          surface: 'none',
        };
    setHexText(draft.accent);
    setBrand(draft);
  };

  const editBrand = (patch: Partial<BrandDraft>) =>
    setBrand((b) => (b ? { ...b, ...patch } : b));

  const saveBrand = () => {
    if (!brandScheme) return;
    const id = brandScheme.id;
    writePref(
      BRANDS_KEY,
      [id, ...brands.filter((x) => x !== id)].slice(0, 6).join(',')
    );
    setToast({
      text: 'Saved as Your brand.',
    });
  };

  const run = async (task: () => Promise<void>, done: string) => {
    if (savingPreference.current || applying.current) return;
    savingPreference.current = true;
    setPreferencePending(true);
    try {
      await task();
      setToast((previous) => ({ ...previous, text: done }));
    } catch (err) {
      setToast((previous) => ({ ...previous, text: errorMessage(err) }));
    } finally {
      savingPreference.current = false;
      setPreferencePending(false);
    }
  };

  const onCardClick = (s: ColorScheme, keyboard: boolean) => {
    // Touch has no hover: first tap previews, second tap on the same card applies.
    if (!keyboard && pointer.current === 'touch' && pinned !== s.id) {
      void preview(s, { touch: true });
      return;
    }
    void apply(s);
  };

  const projectScheme = projectTheme ? schemeFromId(projectTheme.scheme) : null;
  const sameTheme = (a?: ProjectTheme | null, b?: ProjectTheme | null) =>
    Boolean(a && b) &&
    a?.scheme === b?.scheme &&
    a?.fonts === b?.fonts &&
    a?.surfaces === b?.surfaces;
  const isDefault = sameTheme(defaultTheme, projectTheme);

  return (
    <section
      ref={section}
      className={cn('unfold-schemes', className)}
      aria-label="Themes"
      hidden={hidden}
      aria-busy={busy || preferencePending || undefined}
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
              : brand
                ? 'Pick a colour, then apply'
                : 'Hover to preview, click to apply'}
        </span>
        <span className="unfold-schemes__tools ml-auto">
          <Button
            size="sm"
            variant="outline"
            className="unfold-schemes__toggle"
            aria-pressed={withFonts}
            title={withFonts ? 'Themes change fonts' : 'Themes keep your fonts'}
            disabled={busy}
            onClick={() => toggle(FONTS_KEY, withFonts)}
          >
            <span aria-hidden="true">Aa</span>
            <span className="unfold-schemes__label">Fonts</span>
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="unfold-schemes__toggle"
            aria-pressed={withSurfaces}
            title={
              withSurfaces
                ? 'Themes change corners, shadows and glow'
                : 'Themes keep your corners and shadows'
            }
            disabled={busy}
            onClick={() => toggle(SURFACES_KEY, withSurfaces)}
          >
            <span aria-hidden="true">◰</span>
            <span className="unfold-schemes__label">Shapes</span>
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="unfold-schemes__toggle"
            aria-pressed={Boolean(brand)}
            aria-expanded={Boolean(brand)}
            aria-controls="unfold-brand"
            disabled={busy}
            onClick={openBrand}
          >
            <span
              className="unfold-schemes__swatch"
              aria-hidden="true"
              style={
                {
                  '--c': brandCard?.accent ?? 'var(--primary)',
                } as CSSProperties
              }
            />
            <span className="unfold-schemes__label">Brand</span>
          </Button>
          {pinned && !busy ? (
            <Button size="sm" variant="outline" onClick={stop}>
              Cancel
            </Button>
          ) : (
            <Button size="sm" variant="outline" onClick={more} loading={busy}>
              <span aria-hidden="true">↻</span>
              <span className="unfold-schemes__label">More</span>
            </Button>
          )}
        </span>
      </div>

      {brand && brandScheme && (
        <div
          id="unfold-brand"
          className="unfold-brand"
          role="group"
          aria-label="Brand theme"
        >
          <div className="unfold-brand__color">
            <input
              type="color"
              disabled={busy}
              value={'#' + (HEX6.exec(brand.accent)?.[1] ?? '2443cf')}
              aria-label="Brand colour"
              onChange={(e) => {
                setHexText(e.target.value);
                editBrand({ accent: e.target.value });
              }}
            />
            <input
              type="text"
              disabled={busy}
              inputMode="text"
              spellCheck={false}
              maxLength={7}
              value={hexText}
              aria-label="Brand colour hex code"
              aria-invalid={!validHex}
              aria-describedby={!validHex ? 'unfold-brand-error' : undefined}
              onChange={(e) => {
                setHexText(e.target.value);
                const m = HEX6.exec(e.target.value.trim());
                if (m) editBrand({ accent: '#' + m[1] });
              }}
            />
          </div>
          <span className="unfold-brand__seg" role="group" aria-label="Mode">
            {(['light', 'dark'] as const).map((m) => (
              <button
                key={m}
                type="button"
                disabled={busy}
                aria-pressed={brand.mode === m}
                onClick={() => editBrand({ mode: m })}
              >
                {m === 'light' ? 'Light' : 'Dark'}
              </button>
            ))}
          </span>
          <BrandSelect
            label="Brand fonts"
            items={brandFonts}
            value={brand.fonts}
            onChange={(fonts) => editBrand({ fonts })}
            disabled={busy}
          />
          <BrandSelect
            label="Brand shapes"
            items={brandShapes}
            value={brand.surface}
            onChange={(surface) => editBrand({ surface })}
            disabled={busy}
          />
          <span className="unfold-brand__actions">
            <Button
              size="sm"
              variant="ghost"
              onClick={saveBrand}
              disabled={busy || !validHex}
            >
              Save
            </Button>
            <Button
              size="sm"
              onClick={() => void apply(brandScheme)}
              loading={busy}
              disabled={!validHex}
            >
              Apply
            </Button>
          </span>
          {!validHex && (
            <span
              id="unfold-brand-error"
              className="w-full text-xs text-destructive"
            >
              Enter a six-digit hex colour.
            </span>
          )}
        </div>
      )}

      <div
        className="unfold-schemes__list"
        data-active={
          active && picks.some((p) => p.id === active) ? '' : undefined
        }
      >
        {picks.map((s) => {
          const muted = mix(s.bg, s.ink, 0.55);
          const line = mix(s.bg, s.ink, 0.12);
          const look = lookOf(s);
          const pair = look.fonts ? fontPairOf(s) : null;
          const sf = look.surfaces ? surfaceOf(s) : null;
          const detail = [pair?.name, sf?.name].filter(Boolean).join(' · ');
          return (
            <button
              key={s.id}
              type="button"
              className="unfold-scheme"
              aria-pressed={active === s.id}
              aria-label={`${s.name} theme, ${s.mode}${pair ? `, ${pair.name} fonts` : ''}${sf ? `, ${sf.name} shapes` : ''}`}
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
                if (e.pointerType === 'mouse' && !pinned && !brand)
                  void preview(s);
              }}
              onPointerLeave={(e) => {
                if (e.pointerType === 'mouse' && !pinned && !brand) stop();
              }}
              onFocus={(e) => {
                if (
                  !brand &&
                  (e.currentTarget.matches(':focus-visible') ||
                    pointer.current !== 'touch')
                )
                  void preview(s);
              }}
              onBlur={() => {
                if (!pinned && !brand) stop();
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
                {minis && !hidden && (
                  <MiniPreview
                    html={frameHtml}
                    scheme={s}
                    analysis={analysis}
                    fonts={look.fonts}
                    surfaces={look.surfaces}
                    designWidth={viewportWidth}
                    designHeight={viewportHeight}
                  />
                )}
                <span className="unfold-scheme__dots" aria-hidden="true">
                  {[s.bg, muted, s.ink, s.accent].map((c, i) => (
                    <span key={i} style={{ '--c': c } as CSSProperties} />
                  ))}
                </span>
              </span>
              <span className="unfold-scheme__name">
                {s.name}
                <em>{detail || s.mode}</em>
              </span>
            </button>
          );
        })}
      </div>

      {onProjectTheme && (projectScheme || currentScheme || defaultTheme) && (
        <div className="unfold-schemes__project">
          {projectScheme && projectTheme ? (
            <>
              <span>
                <b>{projectScheme.name}</b> is this project’s theme: new
                versions keep it.
              </span>
              {onDefaultTheme && (
                <label>
                  <input
                    type="checkbox"
                    checked={isDefault}
                    disabled={busy || preferencePending}
                    onChange={(e) => {
                      const checked = e.currentTarget.checked;
                      void run(
                        () => onDefaultTheme(checked ? projectTheme : null),
                        checked
                          ? `New projects will start in ${projectScheme.name}.`
                          : 'New projects start without a theme.'
                      );
                    }}
                  />
                  Use for new projects
                </label>
              )}
              {currentScheme &&
                currentTheme &&
                !sameTheme(currentTheme, projectTheme) && (
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={busy}
                    loading={preferencePending}
                    onClick={() =>
                      void run(
                        () => onProjectTheme(currentTheme),
                        `New versions of this project will use ${currentScheme.name}.`
                      )
                    }
                  >
                    Use {currentScheme.name} instead
                  </Button>
                )}
              <Button
                size="sm"
                variant="ghost"
                disabled={busy || preferencePending}
                onClick={() =>
                  void run(
                    () => onProjectTheme(null),
                    'New versions won’t be themed.'
                  )
                }
              >
                Stop
              </Button>
            </>
          ) : currentScheme && currentTheme ? (
            <Button
              size="sm"
              variant="outline"
              disabled={busy}
              loading={preferencePending}
              onClick={() =>
                void run(
                  () => onProjectTheme(currentTheme),
                  `New versions of this project will use ${currentScheme.name}.`
                )
              }
            >
              Keep {currentScheme.name} for new versions
            </Button>
          ) : null}
          {!isDefault && defaultTheme && onDefaultTheme && (
            <Button
              size="sm"
              variant="ghost"
              disabled={busy || preferencePending}
              onClick={() =>
                void run(
                  () => onDefaultTheme(null),
                  'New projects start without a theme.'
                )
              }
            >
              Clear new-project default
            </Button>
          )}
          {preferencePending && (
            <span role="status">Saving theme settings…</span>
          )}
        </div>
      )}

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
            {toast.retry && autoApply && (
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  autoDone.current = null;
                  setToast(null);
                  setAutoAttempt((value) => value + 1);
                }}
              >
                Retry
              </button>
            )}
          </>
        )}
      </div>
    </section>
  );
}
