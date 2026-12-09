import {
  useCallback,
  useEffect,
  useEffectEvent,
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
  designSwatch,
  fontPairOf,
  makeScheme,
  previewOnDocument,
  schemeFromId,
  suggestSchemes,
  surfaceOf,
  transitionDocument,
  type ColorScheme,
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
  ) => Promise<() => void | Promise<void>>;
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
  scrollable: boolean;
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

const HEX6 = /^#?([0-9a-f]{6})$/i;

function draftOf(s: ColorScheme): BrandDraft {
  return {
    accent: s.brand ?? s.accent,
    mode: s.mode,
    fonts: typeof s.fonts === 'string' ? s.fonts : 'none',
    surface: typeof s.surface === 'string' ? s.surface : 'none',
  };
}

function readyArtboard(frame: HTMLIFrameElement, html: string) {
  const doc = frame.contentDocument;
  return doc?.URL === 'about:srcdoc' &&
    doc.body &&
    doc.readyState === 'complete' &&
    frame.getAttribute('srcdoc') === html
    ? doc
    : null;
}

function ThemeCardSample() {
  return (
    <span className="unfold-scheme__card" aria-hidden="true">
      <span className="unfold-scheme__palette">
        <i />
        <i />
        <i />
        <i />
        <i />
      </span>
      <span className="unfold-scheme__letters">Aa</span>
      <span className="unfold-scheme__specimen">
        <span className="unfold-scheme__title">Title</span>
        <span className="unfold-scheme__body">
          Body &amp; <u>link</u>
        </span>
        <span className="unfold-scheme__actions">
          <i />
          <i />
        </span>
        <span className="unfold-scheme__fold" />
      </span>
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
  scrollable,
  className,
}: Props) {
  const analysis = useMemo(() => analyzeDesign(html), [html]);
  const own = useMemo(() => designSwatch(analysis), [analysis]);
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
  const currentFonts =
    currentTheme?.fonts && currentScheme ? fontPairOf(currentScheme) : null;
  const currentShape =
    currentTheme?.surfaces && currentScheme ? surfaceOf(currentScheme) : null;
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
  } | null>(null);
  const current = previewed?.versionId === versionId ? previewed : null;
  const active = current?.id;
  // Previews stay until Save or Discard, so the design can be scrolled and explored.
  const pinned = active ?? null;
  const [comparing, setComparing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<{
    text: string;
    undo?: () => void | Promise<void>;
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
  const handle = useRef<Shown | null>(null);
  const compared = useRef<Shown | null>(null);
  // Where the design is heading. The wipe runs the real swap a frame later, so
  // transition callbacks check this instead of the arguments they closed over.
  const target = useRef<({ id: string; doc: Document } & ThemeLook) | null>(
    null
  );
  const pending = useRef<Promise<Shown | null>>(Promise.resolve(null));
  const loadedFrame = useRef<{ doc: Document; html: string } | null>(null);
  const queued = useRef<{ scheme: ColorScheme; versionId: string } | null>(
    null
  );
  const applying = useRef(false);
  const keep = useRef<{ html: string; version: string } | null>(null);
  const seenVersion = useRef(versionId);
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
    compared.current = null;
    handle.current?.restore();
    handle.current?.removeEscape();
    handle.current = null;
  }, []);

  /** Instant revert: version changes and unmount, when nothing should animate. */
  const stopNow = useCallback(() => {
    const doc = target.current?.doc ?? handle.current?.doc;
    queued.current = null;
    target.current = null;
    if (doc) void transitionDocument(doc, clear, { effect: 'none' });
    else clear();
  }, [clear]);

  /** Fades the design back to how it was. */
  const stop = useCallback(() => {
    if (keep.current) return;
    queued.current = null;
    const incoming = target.current;
    target.current = null;
    setPreviewed(null);
    setComparing(false);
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
      setComparing(false);
      setBrand(null);
    });
    return () => cancelAnimationFrame(id);
  }, [hidden, stopNow]);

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
        look = lookOf(s),
        effect = 'wipe',
      }: {
        look?: ThemeLook;
        effect?: 'wipe' | 'fade' | 'none';
      } = {}
    ): Promise<Shown | null> => {
      if (busy || keep.current || compared.current)
        return Promise.resolve(null);
      const doc = frameRef.current?.contentDocument;
      if (
        !doc ||
        loadedFrame.current?.doc !== doc ||
        loadedFrame.current.html !== frameHtml
      )
        return Promise.resolve(null);
      setComparing(false);
      setPreviewed({ versionId, id: s.id });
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
    [analysis, busy, clear, frameHtml, frameRef, lookOf, stop, versionId]
  );

  const onArtboardLoad = useEffectEvent((frame: HTMLIFrameElement) => {
    const doc = readyArtboard(frame, frameHtml);
    if (!doc) return;
    const previous = loadedFrame.current;
    if (previous?.doc === doc && previous.html !== frameHtml) return;
    const request = queued.current;
    // A late load event for the already usable document must not cancel an
    // active preview. A new document, however, ends the previous preview.
    if (previous?.doc !== doc) {
      keep.current = null;
      stopNow();
      setPreviewed(null);
      setComparing(false);
    }
    loadedFrame.current = { doc, html: frameHtml };
    queued.current = null;
    if (!hidden && request?.versionId === versionId)
      void preview(request.scheme);
  });

  useLayoutEffect(() => {
    const frame = frameRef.current;
    if (!frame) return;
    const changed = seenVersion.current !== versionId;
    seenVersion.current = versionId;
    if (changed && !keep.current) stopNow();
    if (
      keep.current &&
      keep.current.version !== versionId &&
      keep.current.html === frameHtml
    ) {
      // A saved version that serializes identically won't fire a load event.
      keep.current = null;
      stopNow();
    }
    // The theme picker can mount after the artboard (e.g. saved recipes finish
    // loading later). Never associate the outgoing document with a new srcdoc.
    const doc = readyArtboard(frame, frameHtml);
    if (doc && !loadedFrame.current)
      loadedFrame.current = { doc, html: frameHtml };
    const loaded = () => onArtboardLoad(frame);
    frame.addEventListener('load', loaded);
    return () => frame.removeEventListener('load', loaded);
  }, [stopNow, frameHtml, frameRef, versionId]);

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
              : `${s.name} saved as a new version.`,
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
      active ||
      brand ||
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
    active,
    apply,
    autoApply,
    autoAttempt,
    brand,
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
    if (keep.current) return;
    // If the brand editor is open, refreshing suggestions should not undo its draft.
    if (!brand) stop();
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
    const id = target.current?.id;
    const showing = id ? schemeFromId(id) : null;
    if (showing && !showing.custom)
      void preview(showing, {
        look: {
          fonts: key === FONTS_KEY ? !on : withFonts,
          surfaces: key === SURFACES_KEY ? !on : withSurfaces,
        },
      });
  };

  const openBrand = () => {
    queued.current = null;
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
      text: 'Added to your themes. Save to put it on this design.',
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

  /** Cards only preview. Nothing is saved until Save. */
  const choose = (s: ColorScheme) => {
    if (busy || keep.current) return;
    if (brand) setBrand(null);
    if (
      !loadedFrame.current ||
      loadedFrame.current.html !== frameHtml ||
      loadedFrame.current.doc !== frameRef.current?.contentDocument
    ) {
      queued.current = { scheme: s, versionId };
      return;
    }
    void preview(s);
  };

  /** The scheme on screen (built-in, saved brand or the brand draft). */
  const shownScheme = active
    ? ((brandScheme?.id === active ? brandScheme : null) ??
      picks.find((p) => p.id === active) ??
      schemeFromId(active))
    : null;
  const brandReady = !brand || (validHex && brandScheme?.id === active);

  const save = () => {
    if (shownScheme && !compared.current && brandReady) void apply(shownScheme);
  };

  const discard = () => {
    setComparing(false);
    setBrand(null);
    stop();
  };

  // Hold "Compare" to see the design without the theme.
  const compareStart = () => {
    const shown = handle.current;
    const request = target.current;
    if (
      !shown ||
      compared.current ||
      busy ||
      !request ||
      shown.id !== request.id ||
      shown.doc !== request.doc ||
      shown.look.fonts !== request.fonts ||
      shown.look.surfaces !== request.surfaces
    )
      return false;
    compared.current = shown;
    void transitionDocument(shown.doc, shown.restore, { effect: 'none' });
    setComparing(true);
    return true;
  };
  const compareEnd = useCallback(() => {
    const shown = compared.current;
    compared.current = null;
    if (!shown) return;
    setComparing(false);
    const s = schemeFromId(shown.id);
    if (!s || handle.current !== shown || !target.current) return;
    try {
      const restore = previewOnDocument(shown.doc, s, analysis, shown.look);
      handle.current = { ...shown, restore };
    } catch {
      stop();
    }
  }, [analysis, stop]);
  useEffect(() => {
    if (!comparing) return;
    window.addEventListener('blur', compareEnd);
    return () => window.removeEventListener('blur', compareEnd);
  }, [comparing, compareEnd]);

  const projectScheme = projectTheme ? schemeFromId(projectTheme.scheme) : null;
  const sameTheme = (a?: ProjectTheme | null, b?: ProjectTheme | null) =>
    Boolean(a && b) &&
    a?.scheme === b?.scheme &&
    a?.fonts === b?.fonts &&
    a?.surfaces === b?.surfaces;
  const isDefault = sameTheme(defaultTheme, projectTheme);

  return (
    <section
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
            : brand
              ? 'Pick a colour: your design follows along'
              : pinned
                ? scrollable
                  ? 'Scroll your design to check it, then save or discard'
                  : 'Check your design, then save or discard'
                : 'Pick a theme to try it. Nothing changes until you save.'}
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
          <Button
            size="sm"
            variant="outline"
            onClick={more}
            disabled={busy}
            title="Show different themes"
          >
            <span aria-hidden="true">↻</span>
            <span className="unfold-schemes__label">More</span>
          </Button>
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
              title="Keep this as the first card, for every design"
            >
              Add to my themes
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

      {shownScheme && (
        <div
          className="unfold-schemes__review"
          role="region"
          aria-label="Theme preview"
          data-comparing={comparing ? '' : undefined}
        >
          <span className="unfold-schemes__review-text" role="status">
            {comparing ? (
              <>Showing your design without the theme</>
            ) : (
              <>
                Previewing <b>{shownScheme.name}</b>
                {(() => {
                  const look = lookOf(shownScheme);
                  const bits = [
                    look.fonts ? fontPairOf(shownScheme)?.name : null,
                    look.surfaces ? surfaceOf(shownScheme)?.name : null,
                  ].filter(Boolean);
                  return bits.length ? <em> · {bits.join(' · ')}</em> : null;
                })()}
              </>
            )}
          </span>
          <span className="unfold-schemes__review-actions">
            <Button
              size="sm"
              variant="ghost"
              disabled={busy}
              aria-pressed={comparing}
              title="Hold to see your design without the theme"
              onPointerDown={(e) => {
                if (e.button !== 0 || !compareStart()) return;
                e.preventDefault();
                e.currentTarget.setPointerCapture(e.pointerId);
              }}
              onPointerUp={compareEnd}
              onPointerCancel={compareEnd}
              onLostPointerCapture={compareEnd}
              onBlur={compareEnd}
              onContextMenu={(e) => e.preventDefault()}
              onKeyDown={(e) => {
                if (e.key === ' ' || e.key === 'Enter') {
                  e.preventDefault();
                  if (!e.repeat) compareStart();
                }
              }}
              onKeyUp={(e) => {
                if (e.key === ' ' || e.key === 'Enter') compareEnd();
              }}
            >
              Hold to compare
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={busy}
              onClick={discard}
            >
              Discard
            </Button>
            <Button
              size="sm"
              onClick={save}
              loading={busy}
              disabled={comparing || !brandReady}
            >
              Save as new version
            </Button>
          </span>
        </div>
      )}

      <div
        className="unfold-schemes__list"
        data-active={active ? '' : undefined}
      >
        <button
          type="button"
          className="unfold-scheme unfold-scheme--original"
          aria-pressed={!active}
          aria-label={
            currentScheme
              ? `Current look, ${currentScheme.name}. Shows the design without a preview.`
              : 'Original look. Shows the design without a preview.'
          }
          aria-disabled={busy || undefined}
          data-mode={own.mode}
          style={
            {
              '--s-bg': own.bg,
              '--s-ink': own.ink,
              '--s-accent': own.accent,
              '--s-accent2': currentScheme?.accent2,
              '--s-heading': currentFonts?.heading,
              '--s-body': currentFonts?.body,
              '--s-radius': currentShape
                ? `${currentShape.radius[1]}px`
                : undefined,
            } as CSSProperties
          }
          onClick={() => {
            if (!busy && (active || brand || queued.current)) discard();
          }}
        >
          <ThemeCardSample />
          <span className="unfold-scheme__name">
            {currentScheme ? 'Current' : 'Original'}
            <em>{currentScheme ? currentScheme.name : 'as designed'}</em>
          </span>
        </button>
        {picks.map((s) => {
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
              aria-label={`Preview ${s.name} theme, ${s.mode}${pair ? `, ${pair.name} fonts` : ''}${sf ? `, ${sf.name} shapes` : ''}`}
              aria-disabled={busy || undefined}
              data-mode={s.mode}
              style={
                {
                  '--s-bg': s.bg,
                  '--s-ink': s.ink,
                  '--s-accent': s.accent,
                  '--s-accent2': s.accent2,
                  '--s-heading': pair?.heading,
                  '--s-body': pair?.body,
                  '--s-radius': sf ? `${sf.radius[1]}px` : undefined,
                } as CSSProperties
              }
              onClick={() => choose(s)}
            >
              <ThemeCardSample />
              <span className="unfold-scheme__name">
                {s.name}
                <em>{detail || (s.mode === 'dark' ? 'Dark' : 'Light')}</em>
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
                disabled={busy}
                onClick={async () => {
                  stop();
                  setToast(null);
                  setBusy(true);
                  try {
                    await toast.undo?.();
                  } catch (err) {
                    setToast({ text: errorMessage(err), undo: toast.undo });
                  } finally {
                    setBusy(false);
                  }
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
