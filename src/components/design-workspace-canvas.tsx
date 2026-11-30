import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouteContext } from '@tanstack/react-router';
import { cn } from 'cn';
import { Download, GripHorizontal, Images, Minus, Plus, X } from 'lucide-react';
import {
  useCallback,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
} from 'react';

import { Button } from '@/components/ui/button';
import {
  Popover,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger,
} from '@/components/ui/popover';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from '@/components/ui/toast';
import {
  boardLimit,
  canvasPosition,
  imageCanvasPoint,
  saveBoardSchema,
  scaleStops,
  type CanvasPoint,
  type ImagePlacement,
  type SheetPlacement,
} from '@/lib/design-board';
import {
  designBoardQuery,
  saveDesignBoard,
} from '@/lib/design-board.functions';
import { downloadDesignFile } from '@/lib/design-export';
import { loadDesignImage, type EmbeddedDesignImage } from '@/lib/design-image';
import { errorMessage } from '@/lib/public-error';

const dragType = 'application/x-sightline-canvas-image';
const zero = { x: 0, y: 0 };
const pageSize = 8;
const directions: Record<string, CanvasPoint> = {
  ArrowLeft: { x: -1, y: 0 },
  ArrowRight: { x: 1, y: 0 },
  ArrowUp: { x: 0, y: -1 },
  ArrowDown: { x: 0, y: 1 },
};

function useImage(url: string) {
  return useQuery({
    queryKey: ['sightline-design-image', url],
    queryFn: ({ signal }) => loadDesignImage(url, signal),
    staleTime: Infinity,
    gcTime: 60_000,
    retry: false,
    refetchOnWindowFocus: false,
  });
}

function Photo({
  image,
  title,
}: {
  image: EmbeddedDesignImage;
  title: string;
}) {
  return (
    <img
      src={image.data}
      width={image.width}
      height={image.height}
      alt={title}
      draggable={false}
      className="size-full object-contain"
    />
  );
}

function LibraryImage({
  url,
  title,
  placed,
  busy,
  place,
  onDrag,
}: {
  url: string;
  title: string;
  placed: boolean;
  busy: boolean;
  place: () => void;
  onDrag: (active: boolean) => void;
}) {
  const { data, isError, isFetching, refetch } = useImage(url);
  const download = useMutation({
    mutationFn: async (image: EmbeddedDesignImage) => {
      const response = await fetch(image.data);
      if (!response.ok) throw new Error('Image could not be read');
      const blob = await response.blob();
      const ext =
        blob.type === 'image/jpeg'
          ? 'jpg'
          : blob.type === 'image/webp'
            ? 'webp'
            : 'png';
      const name = title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '');
      downloadDesignFile(blob, `sightline-${name || 'image'}.${ext}`);
    },
    onError: (error) =>
      toast.add({
        title: 'Couldn’t download image',
        description: errorMessage(error),
        type: 'error',
      }),
  });
  return (
    <li className="min-w-0">
      <div className="aspect-video overflow-hidden rounded-md bg-muted">
        {data ? (
          <button
            type="button"
            aria-label={`${placed ? 'Find' : 'Add'} ${title} on canvas`}
            disabled={busy}
            draggable={!busy}
            className="block size-full cursor-grab focus-visible:inset-ring-2 focus-visible:inset-ring-ring"
            onClick={place}
            onDragStart={(event) => {
              event.dataTransfer.setData(dragType, url);
              event.dataTransfer.effectAllowed = placed ? 'move' : 'copy';
              onDrag(true);
            }}
            onDragEnd={() => onDrag(false)}
          >
            <Photo image={data} title={title} />
          </button>
        ) : isError && !isFetching ? (
          <div className="grid size-full place-items-center">
            <Button size="sm" variant="ghost" onClick={() => void refetch()}>
              Retry image
            </Button>
          </div>
        ) : (
          <Skeleton className="size-full" />
        )}
      </div>
      <p className="mt-1 truncate text-xs" title={title}>
        {title}
      </p>
      <div className="flex items-center justify-between gap-1">
        <Button
          size="xs"
          variant="ghost"
          disabled={busy || !data}
          onClick={place}
          aria-label={`${placed ? 'Find' : 'Add'} ${title}`}
        >
          {placed ? 'Find' : 'Add'}
        </Button>
        <Button
          size="icon-xs"
          variant="ghost"
          aria-label={`Download ${title}`}
          title="Download original image"
          loading={download.isPending}
          disabled={!data}
          onClick={() => data && download.mutate(data)}
        >
          <Download />
        </Button>
      </div>
    </li>
  );
}

type Drag = { pointer: number; x: number; y: number; start: CanvasPoint };

function useDragPoint(
  point: CanvasPoint,
  commit: (next: CanvasPoint) => void,
  disabled = false,
  start?: () => void
) {
  const drag = useRef<Drag | null>(null);
  const dragged = useRef(false);
  const [preview, setPreview] = useState<CanvasPoint | null>(null);
  function getPoint(event: PointerEvent, from: Drag) {
    return canvasPosition(
      from.start.x + event.clientX - from.x,
      from.start.y + event.clientY - from.y
    );
  }
  function clear() {
    drag.current = null;
    setPreview(null);
  }
  return {
    position: preview ?? point,
    click(event: MouseEvent, action: () => void) {
      if (event.detail === 0 || !dragged.current) action();
      dragged.current = false;
    },
    handlers: {
      onPointerDown(event: PointerEvent<HTMLButtonElement>) {
        if (disabled || !event.isPrimary || event.button !== 0) return;
        dragged.current = false;
        start?.();
        event.currentTarget.setPointerCapture(event.pointerId);
        drag.current = {
          pointer: event.pointerId,
          x: event.clientX,
          y: event.clientY,
          start: point,
        };
      },
      onPointerMove(event: PointerEvent<HTMLButtonElement>) {
        const from = drag.current;
        if (
          from?.pointer === event.pointerId &&
          (dragged.current ||
            Math.hypot(event.clientX - from.x, event.clientY - from.y) >= 4)
        ) {
          dragged.current = true;
          setPreview(getPoint(event, from));
        }
      },
      onPointerUp(event: PointerEvent<HTMLButtonElement>) {
        const from = drag.current;
        if (from?.pointer !== event.pointerId) return;
        clear();
        if (
          !dragged.current &&
          Math.hypot(event.clientX - from.x, event.clientY - from.y) < 4
        )
          return;
        dragged.current = true;
        const next = getPoint(event, from);
        if (next.x !== point.x || next.y !== point.y) commit(next);
      },
      onLostPointerCapture: clear,
      onKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
        const delta = directions[event.key];
        if (!delta || disabled) return;
        event.preventDefault();
        start?.();
        const step = event.shiftKey ? 96 : 16;
        commit(
          canvasPosition(point.x + delta.x * step, point.y + delta.y * step)
        );
      },
    },
  };
}

function ImageTile({
  item,
  title,
  active,
  busy,
  select,
  move,
}: {
  item: ImagePlacement;
  title: string;
  active: boolean;
  busy: boolean;
  select: () => void;
  move: (point: CanvasPoint) => void;
}) {
  const { data, isError } = useImage(item.url);
  const { position, handlers } = useDragPoint(
    imageCanvasPoint(item),
    move,
    busy,
    select
  );
  return (
    <button
      type="button"
      aria-label={`${title} on canvas`}
      aria-pressed={active}
      title={title}
      className={cn(
        'pointer-events-auto absolute z-10 aspect-video w-[calc(var(--photo-scale)*9rem)] -translate-x-1/2 -translate-y-1/2 cursor-grab touch-none overflow-hidden rounded-md bg-card shadow-sm outline-none focus-visible:z-20 focus-visible:ring-2 focus-visible:ring-ring active:cursor-grabbing sm:w-[calc(var(--photo-scale)*10.5rem)]',
        { 'z-20 ring-2 ring-primary': active }
      )}
      style={
        {
          left: position.x,
          top: position.y,
          '--photo-scale': (item.scale ?? 100) / 100,
        } as React.CSSProperties
      }
      onClick={select}
      {...handlers}
    >
      {data ? (
        <Photo image={data} title={title} />
      ) : isError ? (
        <span className="p-1 text-xs">Image couldn’t load</span>
      ) : (
        <Skeleton className="size-full" />
      )}
    </button>
  );
}

export function DesignWorkspaceCanvas({
  chatId,
  assets,
  fitRequest,
  measure,
  viewportWidth,
  fitScale,
  sheetTop,
  editing,
  renderSheet,
  waiting,
}: {
  chatId: string;
  assets: ReadonlyMap<string, string>;
  fitRequest: number;
  measure: (node: HTMLDivElement | null) => void | (() => void);
  viewportWidth: number;
  fitScale: number;
  renderSheet: (scale: number) => ReactNode;
  sheetTop: number;
  editing: boolean;
  waiting: boolean;
}) {
  const queryClient = useQueryClient();
  const { viewer } = useRouteContext({ from: '__root__' });
  const options = designBoardQuery(viewer?.id, chatId);
  const board = useQuery(options);
  const anchor = useRef<HTMLDivElement>(null);
  const bindAnchor = useCallback(
    (node: HTMLDivElement | null) => {
      anchor.current = node;
      return measure(node);
    },
    [measure]
  );
  const panHandle = useRef<HTMLButtonElement>(null);
  const [selected, setSelected] = useState<string | null>('sheet');
  const [imagesOpen, setImagesOpen] = useState(false);
  const [page, setPage] = useState(0);
  const [libraryDrag, setLibraryDrag] = useState(false);
  const [view, setView] = useState<{ fit: number; point: CanvasPoint } | null>(
    null
  );
  const busyGuard = useRef(false);
  const save = useMutation({
    mutationFn: (data: Parameters<typeof saveDesignBoard>[0]['data']) =>
      saveDesignBoard({ data }),
    onSuccess: async ({ board: updated, conflict }) => {
      await queryClient.cancelQueries({
        queryKey: options.queryKey,
        exact: true,
      });
      queryClient.setQueryData(options.queryKey, updated);
      if (conflict) toast.add({ title: conflict, type: 'error' });
    },
    onError: (error) =>
      toast.add({
        title: 'Couldn’t save the canvas arrangement',
        description: errorMessage(error),
        type: 'error',
      }),
    onSettled: () => {
      busyGuard.current = false;
    },
  });
  const current = board.data;
  const busy = save.isPending || !current;
  const optimistic = save.isPending ? save.variables : undefined;
  const items = optimistic?.placements ?? current?.placements ?? [];
  const lastPage = Math.max(0, Math.ceil(assets.size / pageSize) - 1);
  const visiblePage = Math.min(page, lastPage);
  const active = items.find((item) => item.url === selected);
  const sheetSelected = selected === 'sheet';
  const savedSheet: SheetPlacement = current?.sheet ?? zero;
  const sheet = optimistic?.sheet ?? savedSheet;
  const sheetScale = sheet.scale == null ? fitScale : sheet.scale / 100;
  const sheetWidth = viewportWidth * sheetScale;
  const percent = sheetSelected
    ? Math.round(sheetScale * 100)
    : (active?.scale ?? 100);
  const zoomOut = scaleStops.findLast((value) => value < percent);
  const zoomIn = scaleStops.find((value) => value > percent);
  const camera =
    view?.fit === fitRequest
      ? view.point
      : { x: -savedSheet.x, y: -savedSheet.y };
  const setCamera = (point: CanvasPoint) => setView({ fit: fitRequest, point });
  const pan = useDragPoint(camera, setCamera);
  const move = useDragPoint(
    sheet,
    (point) => update(items, { ...sheet, ...point }),
    busy,
    () => {
      setSelected('sheet');
      setCamera(camera);
    }
  );

  function update(
    placements: ImagePlacement[],
    position: SheetPlacement = sheet
  ) {
    if (!current || busyGuard.current) return;
    const parsed = saveBoardSchema.safeParse({
      chatId,
      revision: current.revision,
      placements,
      sheet: position,
    });
    if (!parsed.success) return;
    busyGuard.current = true;
    save.mutate(parsed.data);
  }

  function scaleSelection(scale: number) {
    if (sheetSelected) update(items, { ...sheet, scale });
    else if (active)
      update(
        items.map((item) => (item === active ? { ...item, scale } : item))
      );
  }

  function fitSheet() {
    setSelected('sheet');
    setCamera({ x: -sheet.x, y: -sheet.y });
    if (sheet.scale != null) update(items, { ...sheet, scale: null });
  }

  function place(url: string, point?: CanvasPoint) {
    if (!assets.has(url) || busy) return;
    const existing = items.find((item) => item.url === url);
    const bounds = anchor.current?.getBoundingClientRect();
    if (!bounds) return;
    if (existing && !point) {
      const location = imageCanvasPoint(existing);
      setCamera({
        x: -location.x,
        y: bounds.height / 2 - sheetTop - location.y,
      });
    } else {
      if (!existing && items.length >= boardLimit) {
        toast.add({
          title: `Remove an image to make room. The canvas holds ${boardLimit} images.`,
          type: 'error',
        });
        return;
      }
      const spots = [0.62, 0.41, 0.81].flatMap((y) =>
        [0.77, 0.5, 0.23].map((x) =>
          canvasPosition(
            bounds.width * (x - 0.5) - camera.x,
            bounds.height * y - sheetTop - camera.y
          )
        )
      );
      const next =
        point ??
        spots.find((spot) =>
          items.every((item) => {
            const at = imageCanvasPoint(item);
            return Math.abs(at.x - spot.x) > 86 || Math.abs(at.y - spot.y) > 50;
          })
        ) ??
        spots[0] ??
        zero;
      const placement: ImagePlacement = {
        ...existing,
        url,
        ...next,
        space: 'canvas',
      };
      update(
        existing
          ? items.map((item) => (item === existing ? placement : item))
          : [...items, placement]
      );
    }
    setSelected(url);
    setImagesOpen(false);
  }

  return (
    <div
      className="relative min-h-0 flex-1 overflow-clip"
      onDragOver={(event) => {
        if (busy || !event.dataTransfer.types.includes(dragType)) return;
        event.preventDefault();
        event.dataTransfer.dropEffect =
          event.dataTransfer.effectAllowed === 'move' ? 'move' : 'copy';
      }}
      onDrop={(event) => {
        if (!event.dataTransfer.types.includes(dragType)) return;
        event.preventDefault();
        setLibraryDrag(false);
        const bounds = anchor.current?.getBoundingClientRect();
        if (!bounds) return;
        place(
          event.dataTransfer.getData(dragType),
          canvasPosition(
            event.clientX - bounds.left - bounds.width / 2 - pan.position.x,
            event.clientY - bounds.top - sheetTop - pan.position.y
          )
        );
      }}
    >
      <button
        ref={panHandle}
        type="button"
        aria-label="Pan canvas with arrow keys or drag the background"
        className="absolute inset-0 cursor-grab touch-none focus-visible:inset-ring-2 focus-visible:inset-ring-ring active:cursor-grabbing"
        onClick={(event) => pan.click(event, () => setSelected(null))}
        {...pan.handlers}
      />
      <div
        ref={bindAnchor}
        className="pointer-events-none absolute inset-0 lg:left-[22rem] lg:group-data-[conversation=closed]/workspace:left-0"
      />
      <div className="pointer-events-none absolute inset-0 lg:left-[22rem] lg:group-data-[conversation=closed]/workspace:left-0">
        <div
          className="absolute left-1/2"
          style={{
            top: sheetTop,
            translate: `${pan.position.x}px ${pan.position.y}px`,
          }}
        >
          <div
            className={cn('absolute', editing && 'z-30')}
            style={{
              left: move.position.x - sheetWidth / 2,
              top: move.position.y,
              width: sheetWidth,
            }}
          >
            <button
              type="button"
              aria-label="Select or move design sheet"
              aria-pressed={sheetSelected}
              aria-disabled={busy}
              title="Select the sheet, or move it by dragging this handle or using the arrow keys"
              className={cn(
                'pointer-events-auto absolute bottom-full left-0 mb-1 flex h-7 cursor-grab touch-none items-center gap-1.5 rounded-md bg-card px-2 text-xs font-medium text-card-foreground shadow-sm active:cursor-grabbing',
                { 'ring-2 ring-primary': sheetSelected }
              )}
              onClick={() => setSelected('sheet')}
              {...move.handlers}
            >
              <GripHorizontal className="size-4" /> Design
            </button>
            <div
              inert={!editing}
              className={cn('shadow-sight-surface', {
                'pointer-events-auto': editing && !libraryDrag,
                'ring-2 ring-primary': sheetSelected,
              })}
            >
              {renderSheet(sheetScale)}
            </div>
            {!editing && !libraryDrag ? (
              <button
                type="button"
                aria-label="Select design sheet or drag to pan canvas"
                aria-pressed={sheetSelected}
                title="Click to select the sheet. Drag to pan the canvas."
                className="pointer-events-auto absolute inset-0 cursor-grab touch-none focus-visible:inset-ring-2 focus-visible:inset-ring-ring active:cursor-grabbing"
                onClick={(event) =>
                  pan.click(event, () => setSelected('sheet'))
                }
                {...pan.handlers}
              />
            ) : null}
          </div>
          {items.map((item) => (
            <ImageTile
              key={item.url}
              item={item}
              title={assets.get(item.url) || 'Generated image'}
              active={item === active}
              busy={busy}
              select={() => setSelected(item.url)}
              move={(next) =>
                update(
                  items.map((other) =>
                    other.url === item.url
                      ? { ...other, ...next, space: 'canvas' }
                      : other
                  )
                )
              }
            />
          ))}
        </div>
      </div>
      <div className="absolute right-3 bottom-3 z-30 flex flex-wrap items-center justify-end gap-2 sm:right-5 sm:bottom-5">
        <span
          role="status"
          className="absolute right-0 bottom-full mb-1 rounded-md bg-card px-2 py-1 text-xs whitespace-nowrap text-muted-foreground empty:sr-only"
        >
          {board.isPending
            ? 'Opening arrangement…'
            : save.isPending
              ? 'Saving arrangement…'
              : save.isSuccess && !save.data.conflict
                ? 'Arrangement saved'
                : ''}
        </span>
        {board.isError && !current ? (
          <Button
            size="sm"
            variant="outline"
            className="bg-card"
            loading={board.isFetching}
            onClick={() => void board.refetch()}
          >
            Retry arrangement
          </Button>
        ) : null}
        {active ? (
          <Button
            size="icon-sm"
            variant="outline"
            className="bg-card"
            title="Remove image from canvas"
            aria-label="Remove selected image from canvas"
            disabled={busy}
            onClick={() => {
              update(items.filter((item) => item !== active));
              setSelected(null);
              panHandle.current?.focus({ preventScroll: true });
            }}
          >
            <X />
          </Button>
        ) : null}
        {sheetSelected || active ? (
          <div
            role="group"
            aria-label={sheetSelected ? 'Design scale' : 'Photo scale'}
            className="flex items-center gap-0.5 rounded-lg border bg-card px-1"
          >
            <Button
              size="icon-sm"
              variant="ghost"
              aria-label="Scale selected object down"
              title="Scale down"
              disabled={
                busy || (sheetSelected && waiting) || zoomOut === undefined
              }
              focusableWhenDisabled
              onClick={() => zoomOut !== undefined && scaleSelection(zoomOut)}
            >
              <Minus />
            </Button>
            <output
              aria-label="Selected object scale"
              className="min-w-16 text-center text-xs tabular-nums"
            >
              {sheetSelected ? 'Design' : 'Photo'} {percent}%
            </output>
            <Button
              size="icon-sm"
              variant="ghost"
              aria-label="Scale selected object up"
              title="Scale up"
              disabled={
                busy || (sheetSelected && waiting) || zoomIn === undefined
              }
              focusableWhenDisabled
              onClick={() => zoomIn !== undefined && scaleSelection(zoomIn)}
            >
              <Plus />
            </Button>
          </div>
        ) : null}
        <Button
          size="sm"
          variant="outline"
          className="bg-card"
          aria-label="Fit design to canvas"
          title="Fit and center the design sheet"
          disabled={busy || waiting}
          onClick={fitSheet}
        >
          Fit
        </Button>
        <Popover
          open={imagesOpen}
          onOpenChange={(open) => {
            setImagesOpen(open);
            if (!open) setLibraryDrag(false);
          }}
        >
          <PopoverTrigger
            render={
              <Button
                size="sm"
                variant="outline"
                className="bg-card shadow-sm"
              />
            }
          >
            <Images data-icon="inline-start" /> Images
          </PopoverTrigger>
          <PopoverContent
            side="top"
            align="end"
            className="w-72 max-w-[calc(100vw-1.5rem)]"
          >
            <PopoverTitle>Generated images</PopoverTitle>
            {assets.size ? (
              <>
                <p className="text-xs text-muted-foreground">
                  Click to add or find an image, or drag it onto the canvas.{' '}
                  {items.length}/{boardLimit} placed.
                </p>
                <ul className="grid max-h-[min(44svh,22rem)] grid-cols-2 items-start gap-2 overflow-y-auto">
                  {[...assets]
                    .slice(visiblePage * pageSize, (visiblePage + 1) * pageSize)
                    .map(([url, title]) => (
                      <LibraryImage
                        key={url}
                        url={url}
                        title={title || 'Generated image'}
                        placed={items.some((item) => item.url === url)}
                        busy={busy}
                        place={() => place(url)}
                        onDrag={setLibraryDrag}
                      />
                    ))}
                </ul>
                {lastPage > 0 ? (
                  <div className="flex items-center justify-between gap-2">
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={visiblePage === 0}
                      onClick={() => setPage(visiblePage - 1)}
                    >
                      Previous
                    </Button>
                    <span className="text-xs tabular-nums">
                      {visiblePage + 1} / {lastPage + 1}
                    </span>
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={visiblePage === lastPage}
                      onClick={() => setPage(visiblePage + 1)}
                    >
                      Next
                    </Button>
                  </div>
                ) : null}
              </>
            ) : (
              <p className="text-xs text-muted-foreground">
                Ask for an image in the prompt to add it here.
              </p>
            )}
          </PopoverContent>
        </Popover>
      </div>
    </div>
  );
}
