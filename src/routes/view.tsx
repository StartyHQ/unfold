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
} from 'react';

import { Logo } from '@/components/logo';
import { PrivacyChoices } from '@/components/privacy-choices';
import { AccountButton } from '@/components/studio/account-button';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { loadDesignImage, type EmbeddedDesignImage } from '@/lib/design-image';
import { viewSharedDesign } from '@/lib/design-shares.functions';
import { lockDesignScroll } from '@/lib/lock-design-scroll';
import { choice, onChoice } from '@/lib/analytics';
import { installSiteMeter, meterPath } from '@/lib/site-meter';
import { errorMessage } from '@/lib/public-error';
import {
  designImageReferences,
  prepareDesignImages,
  staticDesignDocument,
} from '@/lib/static-design-document';

export const Route = createFileRoute('/view')({
  head: () => ({
    meta: [
      { title: 'Shared design | Unfold' },
      {
        name: 'description',
        content:
          'Open a view-only Unfold link to see the latest finished artboard without opening the project’s private editor or conversation.',
      },
      { name: 'robots', content: 'noindex, nofollow' },
      { name: 'referrer', content: 'no-referrer' },
    ],
  }),
  component: SharedDesignPage,
});

type SharedArtboard = NonNullable<Awaited<ReturnType<typeof viewSharedDesign>>>;

function SharedDesignPage() {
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
      <ClientOnly fallback={<SharedDesignSkeleton />}>
        <SharedDesign />
      </ClientOnly>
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
  if (valid && share.isPending) return <SharedDesignSkeleton />;
  if (!valid || share.isError || !share.data) {
    return (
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
    );
  }
  return (
    <main className="mx-auto w-full max-w-[94rem] flex-1 px-4 py-5 sm:px-8 sm:py-7">
      <div className="mb-4 flex items-baseline justify-between gap-3">
        <h1 className="min-w-0 text-xl font-medium tracking-tight wrap-break-word sm:text-2xl">
          {share.data.title}
        </h1>
        <span className="shrink-0 rounded-full border px-2.5 py-1 text-xs font-medium text-muted-foreground">
          View only
        </span>
      </div>
      <SharedFrame
        key={key}
        cover={share.data.cover}
        scrollLocked={share.data.scrollLocked}
        metric={share.data.metric}
      />
    </main>
  );
}

function SharedFrame({
  cover,
  scrollLocked,
  metric,
}: Pick<SharedArtboard, 'cover' | 'scrollLocked' | 'metric'>) {
  const width = cover.viewport === 'mobile' ? 390 : 1440;
  const height = cover.viewport === 'mobile' ? 844 : 900;
  const [scale, setScale] = useState(0);
  const [doc, setDoc] = useState<Document | null>(null);
  const privacy = useSyncExternalStore(onChoice, choice, () => null);
  useEffect(() => {
    if (doc && scrollLocked) return lockDesignScroll(doc);
  }, [doc, scrollLocked]);
  useEffect(() => {
    if (doc && metric && privacy !== 'no')
      return installSiteMeter(
        doc,
        window,
        new URL(meterPath, window.location.origin).href,
        metric
      );
  }, [doc, metric, privacy]);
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
    return staticDesignDocument(input, loaded);
  }, [cover.html, pictures.data, prepared]);
  return (
    <>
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
      {pictures.failed && (
        <p
          role="status"
          className="mt-3 text-center text-sm text-muted-foreground"
        >
          Some images couldn’t be loaded.
        </p>
      )}
    </>
  );
}
