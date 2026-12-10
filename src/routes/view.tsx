// Open to everyone on purpose: an unlisted link shows only a static artboard.
import { useQueries, useQuery } from '@tanstack/react-query';
import {
  ClientOnly,
  createFileRoute,
  Link,
  useLocation,
} from '@tanstack/react-router';
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react';

import { Logo } from '@/components/logo';
import { PrivacyChoices } from '@/components/privacy-choices';
import { PrototypeFrame } from '@/components/prototype-frame';
import { DeckShareView } from '@/components/studio/deck-share-view';
import { AccountButton } from '@/components/studio/account-button';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { loadDesignImage, type EmbeddedDesignImage } from '@/lib/design-image';
import { viewSharedDesign } from '@/lib/design-shares.functions';
import { lockDesignScroll } from '@/lib/lock-design-scroll';
import { errorMessage } from '@/lib/public-error';
import {
  designImageReferences,
  prepareDesignImages,
  staticDesignDocument,
} from '@/lib/static-design-document';

export const Route = createFileRoute('/view')({
  validateSearch: (
    search
  ): {
    mode?: 'design' | 'prototype' | 'slideshow' | 'all' | 'present';
    slide?: number;
  } => {
    const mode = search.mode;
    const slide =
      typeof search.slide === 'string' || typeof search.slide === 'number'
        ? Number(search.slide)
        : 0;
    return {
      ...(mode === 'prototype' ||
      mode === 'design' ||
      mode === 'slideshow' ||
      mode === 'all' ||
      mode === 'present'
        ? { mode }
        : {}),
      ...(Number.isSafeInteger(slide) && slide > 0 ? { slide } : {}),
    };
  },
  head: () => ({
    meta: [
      { title: 'Shared project | Unfold' },
      {
        name: 'description',
        content:
          'Open a view-only Unfold link to see the latest saved design or presentation without opening the private workspace.',
      },
      { name: 'robots', content: 'noindex, nofollow' },
      { name: 'referrer', content: 'no-referrer' },
    ],
  }),
  component: SharedDesignPage,
});

type SharedArtboard = Extract<
  NonNullable<Awaited<ReturnType<typeof viewSharedDesign>>>,
  { kind: 'design' }
>;

function SharedDesignPage() {
  return (
    <ClientOnly
      fallback={
        <ShareShell>
          <SharedDesignSkeleton />
        </ShareShell>
      }
    >
      <SharedDesign />
    </ClientOnly>
  );
}

function ShareShell({ children }: { children: ReactNode }) {
  return (
    <div className="sight-studio flex min-h-svh flex-col bg-background font-sans text-foreground">
      <header className="flex min-h-12 items-center justify-between gap-3 border-b bg-card px-4 sm:px-6">
        <Link
          to="/"
          aria-label="Unfold home"
          className="inline-flex min-h-11 items-center"
        >
          <Logo />
        </Link>
        <div className="max-w-40 min-w-0">
          <AccountButton signInTo="/sign-in" />
        </div>
      </header>
      {children}
      <footer className="mt-auto flex items-center justify-end border-t px-4 py-3 sm:px-6">
        <PrivacyChoices className="text-xs text-muted-foreground hover:underline" />
      </footer>
    </div>
  );
}

function SharedDesignSkeleton() {
  return (
    <main
      aria-busy="true"
      className="mx-auto w-full max-w-[94rem] flex-1 px-4 py-6 sm:px-8"
    >
      <h1 className="sr-only">Shared design</h1>
      <Skeleton className="mb-4 h-7 w-44" />
      <Skeleton className="aspect-video max-h-[75svh] w-full" />
    </main>
  );
}

function SharedDesign() {
  const key = useLocation({
    select: (location) => location.hash.replace(/^#/, ''),
  });
  const valid =
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      key
    );
  const share = useQuery({
    queryKey: ['view-shared-design', key],
    queryFn: () => viewSharedDesign({ data: key }),
    enabled: valid,
    staleTime: 0,
    gcTime: 0,
    retry: false,
  });
  const title = share.data?.title;
  useEffect(() => {
    if (!title) return;
    const previous = document.title;
    document.title = `${title} | Unfold`;
    return () => {
      document.title = previous;
    };
  }, [title]);
  if (valid && share.isPending)
    return (
      <ShareShell>
        <SharedDesignSkeleton />
      </ShareShell>
    );
  if (!valid || share.isError || !share.data) {
    return (
      <ShareShell>
        <main className="mx-auto w-full max-w-xl flex-1 px-6 py-16">
          <h1 className="text-2xl font-medium tracking-tight">
            {share.isError
              ? 'Couldn’t load this design'
              : 'This view link is no longer active'}
          </h1>
          <p className="mt-4 text-sm">
            {share.isError
              ? errorMessage(share.error)
              : 'Check that you have the full link, or ask the project owner for a new one.'}
          </p>
          {share.isError && (
            <Button
              variant="outline"
              className="mt-4"
              loading={share.isFetching}
              onClick={() => void share.refetch()}
            >
              Try again
            </Button>
          )}
        </main>
      </ShareShell>
    );
  }
  return share.data.kind === 'deck' ? (
    <ShareShell>
      <SharedDeck key={key} shareKey={key} deck={share.data} />
    </ShareShell>
  ) : (
    <SharedFrame key={key} shareKey={key} artboard={share.data} />
  );
}

function SharedDeck({
  shareKey,
  deck,
}: {
  shareKey: string;
  deck: Extract<
    NonNullable<Awaited<ReturnType<typeof viewSharedDesign>>>,
    { kind: 'deck' }
  >;
}) {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const mode =
    search.mode === 'all' || search.mode === 'present'
      ? search.mode
      : 'slideshow';
  return (
    <DeckShareView
      share={deck}
      shareKey={shareKey}
      mode={mode}
      slideNumber={search.slide ?? 1}
      onChange={(next, index) => {
        void navigate({
          to: '/view',
          search: {
            ...(next !== 'slideshow' ? { mode: next } : {}),
            slide: index + 1,
          },
          hash: shareKey,
          hashScrollIntoView: false,
          resetScroll: false,
          replace: true,
        });
      }}
    />
  );
}

const phoneQuery = '(width < 768px)';
function subscribePhone(listener: () => void) {
  const media = window.matchMedia(phoneQuery);
  media.addEventListener('change', listener);
  return () => media.removeEventListener('change', listener);
}
const isPhone = () => window.matchMedia(phoneQuery).matches;

function SharedFrame({
  shareKey,
  artboard,
}: {
  shareKey: string;
  artboard: SharedArtboard;
}) {
  const { cover, scrollLocked, title } = artboard;
  const { mode } = Route.useSearch();
  const navigate = Route.useNavigate();
  const phone = useSyncExternalStore(subscribePhone, isPhone, () => false);
  const prototype =
    (mode === 'prototype' || mode === 'design'
      ? mode
      : phone
        ? 'prototype'
        : 'design') === 'prototype';
  const changeMode = useCallback(
    (next: 'design' | 'prototype') => {
      void navigate({
        to: '/view',
        search: { mode: next },
        hash: shareKey,
        hashScrollIntoView: false,
        replace: true,
      });
    },
    [navigate, shareKey]
  );
  const closePrototype = useCallback(() => changeMode('design'), [changeMode]);
  const width = cover.viewport === 'mobile' ? 390 : 1440;
  const height = cover.viewport === 'mobile' ? 844 : 900;
  const [scale, setScale] = useState(0);
  const [doc, setDoc] = useState<Document | null>(null);
  useEffect(() => {
    if (!prototype && doc && scrollLocked) return lockDesignScroll(doc);
  }, [doc, prototype, scrollLocked]);
  const measure = useCallback(
    (node: HTMLDivElement | null) => {
      if (!node) return;
      const observer = new ResizeObserver(([entry]) => {
        if (entry) setScale(Math.min(1, entry.contentRect.width / width));
      });
      observer.observe(node);
      return () => observer.disconnect();
    },
    [width]
  );
  const prepared = useMemo(() => {
    const images = new Set(cover.images);
    const edits = cover.edits.map(({ placements, images }) => ({
      placements,
      newImages: new Set(images),
    }));
    const { input } = prepareDesignImages(cover.html, edits, images);
    return {
      images,
      edits,
      input,
      urls: designImageReferences(input).filter((url) => images.has(url)),
    };
  }, [cover]);
  const pictures = useQueries({
    queries: prepared.urls.map((url) => ({
      queryKey: ['shared-design-image', url],
      queryFn: ({ signal }: { signal: AbortSignal }) =>
        loadDesignImage(url, signal),
      staleTime: Infinity,
      gcTime: 0,
      retry: false,
    })),
    combine: (results) => ({
      data: results.map((result) => result.data),
      busy: results.some((result) => result.isPending),
      failed: results.some((result) => result.isError),
    }),
  });
  const html = useMemo(() => {
    const loaded = new Map<string, EmbeddedDesignImage>();
    prepared.urls.forEach((url, i) => {
      const image = pictures.data[i];
      if (image) loaded.set(url, image);
    });
    const input =
      loaded.size === prepared.urls.length || !prepared.edits.length
        ? prepared.input
        : prepareDesignImages(
            cover.html,
            prepared.edits,
            prepared.images,
            loaded
          ).input;
    return staticDesignDocument(input, loaded, false, {
      prototypeLinks: prototype,
    });
  }, [cover.html, pictures.data, prepared, prototype]);
  if (prototype)
    return (
      <main className="sight-studio bg-background font-sans text-foreground">
        <PrototypeFrame
          html={html}
          width={width}
          height={height}
          scrollLocked={scrollLocked}
          device={cover.viewport}
          fill
          title={title}
          busy={pictures.busy}
          imagesFailed={pictures.failed}
          onClose={closePrototype}
        />
      </main>
    );
  return (
    <ShareShell>
      <main className="mx-auto w-full max-w-[94rem] flex-1 px-4 py-5 sm:px-8 sm:py-7">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 flex-wrap items-center gap-3">
            <h1 className="min-w-0 text-xl font-medium tracking-tight wrap-break-word sm:text-2xl">
              {title}
            </h1>
            <span className="shrink-0 rounded-full border px-2.5 py-1 text-xs font-medium text-muted-foreground">
              View only
            </span>
          </div>
          <div
            className="sight-view-switch flex items-center gap-0.5 rounded-lg border bg-background p-0.5"
            role="group"
            aria-label="View mode"
          >
            <Button
              size="sm"
              variant="secondary"
              aria-pressed="true"
              onClick={closePrototype}
            >
              Design
            </Button>
            <Button
              size="sm"
              variant="ghost"
              aria-pressed="false"
              onClick={() => changeMode('prototype')}
            >
              Prototype
            </Button>
          </div>
        </div>
        <div
          ref={measure}
          aria-busy={pictures.busy}
          className="relative mx-auto w-full overflow-hidden rounded-lg bg-card ring-1 ring-border"
          style={{ maxWidth: width, aspectRatio: `${width} / ${height}` }}
        >
          {scale > 0 && !pictures.busy ? (
            <iframe
              title="Shared artboard"
              sandbox="allow-same-origin"
              referrerPolicy="no-referrer"
              srcDoc={html}
              width={width}
              height={height}
              className="absolute inset-0 max-w-none origin-top-left border-0 bg-card"
              style={{ scale }}
              onLoad={(event) => setDoc(event.currentTarget.contentDocument)}
            />
          ) : (
            <Skeleton className="absolute inset-0 size-full" />
          )}
        </div>
        {scrollLocked && (
          <p className="mt-3 text-center text-xs text-muted-foreground">
            This preview shows the first screen.
          </p>
        )}
        {pictures.failed && (
          <p
            role="status"
            className="mt-3 text-center text-sm text-muted-foreground"
          >
            Some images couldn’t be loaded.
          </p>
        )}
      </main>
    </ShareShell>
  );
}
