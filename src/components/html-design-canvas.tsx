import { useQueries, type UseQueryResult } from '@tanstack/react-query';
import { ClientOnly } from '@tanstack/react-router';
import { Download, Monitor, Smartphone } from 'lucide-react';
import { useCallback, useMemo, useState } from 'react';

import { DesignWait } from '@/components/design-wait';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import type { ChatMessage } from '@/hooks/use-agent-chat';
import {
  designImageUrls,
  loadDesignImage,
  type EmbeddedDesignImage,
} from '@/lib/design-image';
import {
  designImagePlacements,
  htmlDesignOf,
  isDesignImageReply,
} from '@/lib/design-studio';
import {
  designImageReferences,
  prepareDesignImages,
  staticDesignDocument,
  type DesignImageEdit,
} from '@/lib/static-design-document';

type Viewport = 'desktop' | 'mobile';

export function HtmlDesignCanvas({
  messages,
  writing,
  pending,
  loading,
  failed,
}: {
  messages: ChatMessage[];
  writing: boolean;
  pending: boolean;
  loading: boolean;
  failed: boolean;
}) {
  const [selection, setSelection] = useState<{
    value: string;
    latest: string;
  }>();
  const versions = useMemo(() => {
    let viewport: Viewport = 'desktop';
    const images = new Set<string>();
    const collected: {
      html: string;
      viewport: Viewport;
      id: string;
      images: Set<string>;
      edits: DesignImageEdit[];
    }[] = [];
    for (const [index, message] of messages.entries()) {
      if (message.role === 'user') {
        if (message.content.startsWith('Target viewport: mobile.'))
          viewport = 'mobile';
        if (message.content.startsWith('Target viewport: desktop.'))
          viewport = 'desktop';
      }
      if (
        message.role !== 'assistant' ||
        message.stopped ||
        message.failed ||
        (index === messages.length - 1 && (writing || failed))
      )
        continue;
      const newImages = new Set(designImageUrls(message.files));
      for (const url of newImages) images.add(url);
      const previous = collected.at(-1);
      if (isDesignImageReply(message.content) && previous) {
        collected.push({
          ...previous,
          id: String(index),
          images: new Set(images),
          edits: [
            ...previous.edits,
            { placements: designImagePlacements(message.content), newImages },
          ],
        });
        continue;
      }
      const html = htmlDesignOf(message.content);
      if (html)
        collected.push({
          html,
          viewport,
          id: String(index),
          images: new Set(images),
          edits: [],
        });
    }
    return collected;
  }, [messages, writing, failed]);
  const latest = versions.at(-1);
  const chosen =
    (selection?.latest === latest?.id
      ? versions.find((item) => item.id === selection?.value)
      : null) ?? latest;
  const items = versions.map(({ id }, i) => ({
    value: id,
    label: `Version ${i + 1}`,
  }));

  return (
    <section aria-labelledby="html-canvas-title" className="min-w-0">
      <div className="mb-3 flex min-h-9 flex-wrap items-center justify-between gap-2">
        <h2 id="html-canvas-title" className="font-heading text-lg font-medium">
          Design canvas
        </h2>
        {chosen && latest && items.length > 1 ? (
          <Select
            items={items}
            value={chosen.id}
            onValueChange={(value) =>
              value && setSelection({ value, latest: latest.id })
            }
          >
            <SelectTrigger aria-label="Design version" size="sm">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {[...items].reverse().map((item) => (
                <SelectItem key={item.value} value={item.value}>
                  {item.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        ) : null}
      </div>
      {pending ? (
        <div className="grid min-h-64 place-items-center px-3 py-5 text-center">
          <DesignWait
            title="Working on your design"
            description="You can return to this conversation later."
          />
        </div>
      ) : null}
      {chosen ? (
        <ClientOnly
          fallback={<Skeleton className="h-80 w-full rounded-2xl bg-card/70" />}
        >
          <HtmlPreview
            key={`${chosen.id}:${chosen.viewport}`}
            source={chosen.html}
            initialViewport={chosen.viewport}
            images={chosen.images}
            edits={chosen.edits}
          />
        </ClientOnly>
      ) : !pending && loading ? (
        <Skeleton className="h-64 w-full rounded-2xl bg-card/70" />
      ) : !pending ? (
        <div className="grid min-h-40 place-items-center px-3 py-5 text-center">
          <div>
            <p className="font-heading text-xl font-medium">
              No HTML design yet
            </p>
            <p className="mx-auto mt-1 max-w-64 text-sm text-muted-foreground">
              Describe a screen in the prompt or start with an idea below.
            </p>
          </div>
        </div>
      ) : null}
    </section>
  );
}

function combineImages(results: UseQueryResult<EmbeddedDesignImage>[]) {
  return {
    data: results.map(({ data }) => data ?? null),
    loading: results.some(
      ({ data, isPending, isFetching }) => !data && (isPending || isFetching)
    ),
    failed: results.filter(({ isError }) => isError).length,
    retry: results
      .filter(({ isError }) => isError)
      .map(({ refetch }) => refetch),
  };
}

function HtmlPreview({
  source,
  initialViewport,
  images,
  edits,
}: {
  source: string;
  initialViewport: Viewport;
  images: ReadonlySet<string>;
  edits: readonly DesignImageEdit[];
}) {
  const [viewport, setViewport] = useState(initialViewport);
  const [available, setAvailable] = useState(0);
  const prepared = useMemo(() => {
    const { input, missed } = prepareDesignImages(source, edits, images);
    const references = designImageReferences(input);
    const urls = references.filter((url) => images.has(url));
    return { input, urls, missed: missed + references.length - urls.length };
  }, [source, edits, images]);
  const picture = useQueries({
    queries: prepared.urls.map((url) => ({
      queryKey: ['sightline-design-image', url],
      queryFn: ({ signal }) => loadDesignImage(url, signal),
      staleTime: Infinity,
      gcTime: 60_000,
      retry: false,
      refetchOnWindowFocus: false,
    })),
    combine: combineImages,
  });
  const missingImage = prepared.missed > 0 || picture.failed > 0;
  const html = useMemo(() => {
    const loaded = new Map<string, EmbeddedDesignImage>();
    prepared.urls.forEach((url, index) => {
      const image = picture.data[index];
      if (image) loaded.set(url, image);
    });
    const input =
      loaded.size === prepared.urls.length || !edits.length
        ? prepared.input
        : prepareDesignImages(source, edits, images, loaded).input;
    return staticDesignDocument(input, loaded);
  }, [prepared, picture.data, source, edits, images]);
  const width = viewport === 'desktop' ? 1024 : 375;
  const scale = Math.min(1, (available || width) / width);
  const height = Math.max(300, Math.min(520, available * 0.8));
  const measure = useCallback((node: HTMLDivElement | null) => {
    if (!node) return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setAvailable(entry.contentRect.width);
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  function download() {
    const url = URL.createObjectURL(
      new Blob([html], { type: 'text/html;charset=utf-8' })
    );
    const link = document.createElement('a');
    link.href = url;
    link.download = 'sightline-design.html';
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <div className="rounded-2xl border border-sky-line bg-card p-2 shadow-sight-surface sm:p-3">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div
          className="flex items-center gap-1"
          role="group"
          aria-label="Preview width"
        >
          <Button
            variant={viewport === 'desktop' ? 'secondary' : 'ghost'}
            size="icon-sm"
            aria-label="Wide preview"
            aria-pressed={viewport === 'desktop'}
            onClick={() => setViewport('desktop')}
          >
            <Monitor aria-hidden="true" />
          </Button>
          <Button
            variant={viewport === 'mobile' ? 'secondary' : 'ghost'}
            size="icon-sm"
            aria-label="Phone preview"
            aria-pressed={viewport === 'mobile'}
            onClick={() => setViewport('mobile')}
          >
            <Smartphone aria-hidden="true" />
          </Button>
        </div>
        <Button
          size="sm"
          variant="outline"
          onClick={download}
          loading={picture.loading}
        >
          <Download aria-hidden="true" />
          Download HTML
        </Button>
      </div>
      {picture.loading ? (
        <p role="status" className="mb-2 px-1 text-sm text-muted-foreground">
          {prepared.urls.length === 1
            ? 'Embedding the generated image…'
            : 'Embedding the generated images…'}
        </p>
      ) : missingImage ? (
        <div className="mb-2 flex flex-wrap items-center gap-x-2 gap-y-1 px-1">
          <p role="status" className="text-sm text-muted-foreground">
            {prepared.missed > 0
              ? 'Some image slots are still empty. Ask to fill them again in the prompt.'
              : 'Some images couldn’t be loaded. The download includes the images that loaded.'}
          </p>
          {picture.failed > 0 ? (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => picture.retry.forEach((refetch) => void refetch())}
            >
              Retry images
            </Button>
          ) : null}
        </div>
      ) : null}
      <div ref={measure} className="overflow-hidden rounded-lg bg-muted">
        <div
          className="relative mx-auto max-w-full"
          style={{ width: width * scale, height }}
        >
          {picture.loading ? (
            <Skeleton className="size-full" />
          ) : available > 0 ? (
            <iframe
              title="Generated HTML design preview"
              sandbox=""
              referrerPolicy="no-referrer"
              srcDoc={html}
              className="absolute top-0 left-0 block max-w-none origin-top-left border-0 bg-card"
              style={{
                width,
                height: height / scale,
                transform: `scale(${scale})`,
              }}
            />
          ) : null}
        </div>
      </div>
    </div>
  );
}
