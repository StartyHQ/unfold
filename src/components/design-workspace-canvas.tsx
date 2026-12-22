import { useMutation, useQuery } from '@tanstack/react-query';
import { useRouteContext } from '@tanstack/react-router';
import { cn } from 'cn';
import { createPortal } from 'react-dom';
import { Download, GripHorizontal, Images, Minus, Plus, X } from 'lucide-react';
import {
  useCallback,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
  type ReactElement,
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
import { useDesignArrangement } from '@/hooks/use-design-arrangement';
import {
  listenCanvasPinch,
  pinchCamera,
  type StartCanvasPinch,
} from '@/lib/canvas-pinch';
import {
  boardLimit,
  canvasPosition,
  imageCanvasPoint,
  scaleStops,
  type CanvasPoint,
  type ImagePlacement,
  type SheetPlacement,
} from '@/lib/design-board';
import { downloadDesignFile } from '@/lib/design-export';
import { useDesignAccess } from '@/hooks/use-design-access';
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
      downloadDesignFile(blob, `unfold-${name || 'image'}.${ext}`);
    },
    onError: (error) =>
      toast.add({
        title: 'Couldn’t download image',
        description: errorMessage(error),
        type: 'error',
      }),
  });
  const { paid } = useDesignAccess();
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
        {paid && (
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
        )}
      </div>
    </li>
  );
}

type Drag = { pointer: number; x: number; y: number; start: CanvasPoint };

type DragPointer = Pick<
  globalThis.PointerEvent,
  'pointerId' | 'clientX' | 'clientY' | 'isPrimary' | 'button'
>;

export type SheetSurfaceDrag = {
  select: () => void;
  startPinch?: StartCanvasPinch;
  begin: (event: DragPointer) => boolean;
  move: (event: DragPointer) => void;
  finish: (event: DragPointer) => boolean;
  cancel: (event: DragPointer) => void;
};

function useDragPoint(
  point: CanvasPoint,
  commit: (next: CanvasPoint) => void,
  disabled = false,
  start?: () => void,
  zoom = 1,
  middle = false
) {
  const drag = useRef<Drag | null>(null);
  const dragged = useRef(false);
  const [preview, setPreview] = useState<CanvasPoint | null>(null);
  function getPoint(event: DragPointer, from: Drag) {
    return canvasPosition(
      from.start.x + (event.clientX - from.x) / zoom,
      from.start.y + (event.clientY - from.y) / zoom
    );
  }
  function clear() {
    drag.current = null;
    setPreview(null);
  }
  const surface: SheetSurfaceDrag = {
    select() {
      if (!disabled) start?.();
    },
    begin(event) {
      if (
        disabled ||
        !event.isPrimary ||
        (event.button !== 0 && (!middle || event.button !== 1)) ||
        drag.current
      )
        return false;
      dragged.current = false;
      start?.();
      drag.current = {
        pointer: event.pointerId,
        x: event.clientX,
        y: event.clientY,
        start: point,
      };
      return true;
    },
    move(event) {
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
    finish(event) {
      const from = drag.current;
      if (from?.pointer !== event.pointerId) return false;
      clear();
      if (
        !dragged.current &&
        Math.hypot(event.clientX - from.x, event.clientY - from.y) < 4
      )
        return false;
      dragged.current = true;
      const next = getPoint(event, from);
      if (next.x !== point.x || next.y !== point.y) commit(next);
      return true;
    },
    cancel(event) {
      if (drag.current?.pointer === event.pointerId) clear();
    },
  };
  return {
    position: preview ?? point,
    abort: clear,
    surface,
    click(event: MouseEvent, action: () => void) {
      if (event.detail === 0 || !dragged.current) action();
      dragged.current = false;
    },
    handlers: {
      onPointerDown(event: PointerEvent<HTMLButtonElement>) {
        if (surface.begin(event))
          event.currentTarget.setPointerCapture(event.pointerId);
      },
      onPointerMove: surface.move,
      onPointerUp(event: PointerEvent<HTMLButtonElement>) {
        surface.finish(event);
      },
      onLostPointerCapture: surface.cancel,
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
  zoom,
}: {
  item: ImagePlacement;
  title: string;
  active: boolean;
  busy: boolean;
  select: (extend?: boolean) => void;
  move: (point: CanvasPoint) => void;
  zoom: number;
}) {
  const { data, isError } = useImage(item.url);
  const { position, handlers } = useDragPoint(
    imageCanvasPoint(item),
    (point) => {
      select();
      move(point);
    },
    busy,
    undefined,
    zoom
  );
  return (
    <button
      type="button"
      aria-label={`${title} on canvas`}
      aria-pressed={active}
      data-sight-object={item.url}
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
      onClick={(event) => select(event.shiftKey)}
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
  viewportHeight,
  frameLabel,
  frameTools,
  picturesSlot,
  frameSchemes,
  frameContext,
  pending,
  reveal,
}: {
  chatId: string;
  assets: ReadonlyMap<string, string>;
  fitRequest: number;
  measure: (node: HTMLDivElement | null) => void | (() => void);
  viewportWidth: number;
  fitScale: number;
  renderSheet: (scale: number, surface?: SheetSurfaceDrag) => ReactNode;
  sheetTop: number;
  editing: boolean;
  waiting: boolean;
  viewportHeight: number;
  frameLabel: string;
  frameTools: ReactNode;
  picturesSlot?: HTMLElement | null;
  frameSchemes?: (selected: boolean) => ReactNode;
  frameContext: (handle: ReactElement) => ReactNode;
  pending: boolean;
  reveal: boolean;
}) {
  const { viewer } = useRouteContext({ from: '__root__' });
  const {
    query: board,
    arrangement,
    edit,
    saving,
    saved,
  } = useDesignArrangement(viewer?.id, chatId);
  const anchor = useRef<HTMLDivElement>(null);
  const area = useRef<HTMLDivElement>(null);
  const bindAnchor = useCallback(
    (node: HTMLDivElement | null) => {
      anchor.current = node;
      return measure(node);
    },
    [measure]
  );
  const panHandle = useRef<HTMLButtonElement>(null);
  const [selected, setSelected] = useState<string | null>('sheet');
  const [extra, setExtra] = useState<string[]>([]);
  const [marquee, setMarquee] = useState<{
    x: number;
    y: number;
    endX: number;
    endY: number;
  } | null>(null);
  const marqueeStart = useRef<{ x: number; y: number; pointer: number } | null>(
    null
  );
  const marqueeClick = useRef(false);
  const [imagesOpen, setImagesOpen] = useState(false);
  const [page, setPage] = useState(0);
  const [libraryDrag, setLibraryDrag] = useState(false);
  const [view, setView] = useState<{
    fit: number;
    point: CanvasPoint | null;
    zoom: number;
    smooth: boolean;
  }>({
    fit: fitRequest,
    point: null,
    zoom: 1,
    smooth: false,
  });
  const busy = !arrangement;
  const items = arrangement?.placements ?? [];
  const lastPage = Math.max(0, Math.ceil(assets.size / pageSize) - 1);
  const visiblePage = Math.min(page, lastPage);
  const active = items.find((item) => item.url === selected);
  const sheetSelected = selected === 'sheet' || extra.includes('sheet');
  const objectSelected = extra.length === 0;
  const sheet: SheetPlacement = arrangement?.sheet ?? zero;
  const sheetScale = sheet.scale == null ? fitScale : sheet.scale / 100;
  const fitZoom = fitScale / sheetScale;
  const minZoom = Math.min(0.1, fitZoom);
  const manual = view.fit === fitRequest ? view.point : null;
  const zoom = manual ? view.zoom : fitZoom;
  const sheetWidth = viewportWidth * sheetScale;
  const percent = sheetSelected
    ? Math.round(sheetScale * 100)
    : (active?.scale ?? 100);
  const zoomOut = scaleStops.findLast((value) => value < percent);
  const zoomIn = scaleStops.find((value) => value > percent);
  // Fit follows the available space and the saved sheet, including when the
  // arrangement arrives after the HTML. It never writes to the arrangement.
  const camera = manual ?? { x: -sheet.x * zoom, y: -sheet.y * zoom };
  const setCamera = (point: CanvasPoint, smooth = false) =>
    setView({ fit: fitRequest, point, zoom, smooth });
  const pan = useDragPoint(camera, setCamera, false, undefined, 1, true);
  function selectObject(id: string | null, extend = false) {
    if (!id || !extend) {
      setExtra([]);
      setSelected(id);
      return;
    }
    if (id === selected) {
      setSelected(extra[0] ?? null);
      setExtra(extra.slice(1));
    } else if (extra.includes(id)) {
      setExtra(extra.filter((item) => item !== id));
    } else if (!selected) setSelected(id);
    else setExtra([...extra, id]);
  }
  const move = useDragPoint(
    sheet,
    (point) => {
      selectObject('sheet');
      if (!manual) setCamera(camera);
      edit((base) => ({
        ...base,
        sheet: { ...base.sheet, ...point },
      }));
    },
    busy,
    undefined,
    zoom
  );
  const startPinch: StartCanvasPinch = (first) => {
    const bounds = anchor.current?.getBoundingClientRect();
    if (!bounds) return;
    const toOrigin = ({ center, distance }: typeof first) => ({
      distance,
      center: {
        x: center.x - bounds.left - bounds.width / 2,
        y: center.y - bounds.top - sheetTop,
      },
    });
    const from = toOrigin(first);
    const base = { point: pan.position, zoom };
    pan.abort();
    return (next) =>
      setView({
        fit: fitRequest,
        ...pinchCamera(from, toOrigin(next), base, minZoom),
        smooth: false,
      });
  };
  const startBackgroundPinch = useEffectEvent(startPinch);
  const sheetSurface: SheetSurfaceDrag = {
    ...move.surface,
    select: () => selectObject('sheet'),
    startPinch,
  };

  function zoomAt(next: number, x = 0, y = 0, smooth = false) {
    const value = Math.min(4, Math.max(minZoom, next));
    if (value === zoom) return;
    const ratio = value / zoom;
    setView({
      fit: fitRequest,
      zoom: value,
      point: { x: x - (x - camera.x) * ratio, y: y - (y - camera.y) * ratio },
      smooth,
    });
  }

  const wheelCanvas = useEffectEvent((event: WheelEvent) => {
    if (
      !(event.target instanceof Element) ||
      !event.target.closest('[data-sight-pan]')
    )
      return;
    const bounds = anchor.current?.getBoundingClientRect();
    if (!bounds) return;
    event.preventDefault();
    const unit =
      event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? bounds.height : 1;
    if (event.ctrlKey || event.metaKey) {
      zoomAt(
        zoom * Math.exp(-event.deltaY * unit * 0.009),
        event.clientX - bounds.left - bounds.width / 2,
        event.clientY - bounds.top - sheetTop
      );
    } else {
      setCamera(
        canvasPosition(
          camera.x - event.deltaX * unit,
          camera.y - event.deltaY * unit
        )
      );
    }
  });
  const keyboardCanvas = useEffectEvent((event: globalThis.KeyboardEvent) => {
    if (
      !event.shiftKey ||
      (event.code !== 'Digit1' && event.key !== '1' && event.key !== '!') ||
      waiting ||
      document.querySelector('[aria-modal="true"][data-open]')
    )
      return;
    if (
      event.target instanceof Element &&
      event.target.closest('input,textarea,[contenteditable]')
    )
      return;
    event.preventDefault();
    fitSheet();
  });
  useEffect(() => {
    const node = area.current;
    node?.addEventListener('wheel', wheelCanvas, { passive: false });
    const stopPinch =
      node &&
      listenCanvasPinch(
        node,
        ({ clientX, clientY }) => ({ x: clientX, y: clientY }),
        (first) => startBackgroundPinch(first),
        ({ target }) =>
          target instanceof Element &&
          Boolean(target.closest('[data-sight-pan]'))
      );
    document.addEventListener('keydown', keyboardCanvas, true);
    return () => {
      node?.removeEventListener('wheel', wheelCanvas);
      stopPinch?.();
      document.removeEventListener('keydown', keyboardCanvas, true);
    };
  }, []);

  function editPhoto(
    url: string,
    change: (item: ImagePlacement) => ImagePlacement | null
  ) {
    edit((base) => {
      if (!base.placements.some((item) => item.url === url)) return base;
      return {
        ...base,
        placements: base.placements.flatMap((item) => {
          const next = item.url === url ? change(item) : item;
          return next ? [next] : [];
        }),
      };
    });
  }

  function scaleSelection(scale: number) {
    if (sheetSelected) {
      if (!manual) setCamera(camera);
      edit((base) => ({
        ...base,
        sheet: { ...zero, ...base.sheet, scale },
      }));
    } else if (active) editPhoto(active.url, (item) => ({ ...item, scale }));
  }

  function fitSheet() {
    selectObject('sheet');
    setView({
      fit: fitRequest,
      point: null,
      zoom: 1,
      smooth: true,
    });
  }

  function place(url: string, point?: CanvasPoint) {
    if (!assets.has(url) || busy) return;
    const existing = items.find((item) => item.url === url);
    const bounds = anchor.current?.getBoundingClientRect();
    if (!bounds) return;
    if (existing && !point) {
      const location = imageCanvasPoint(existing);
      setCamera(
        {
          x: -location.x * zoom,
          y: bounds.height / 2 - sheetTop - location.y * zoom,
        },
        true
      );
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
            (bounds.width * (x - 0.5) - camera.x) / zoom,
            (bounds.height * y - sheetTop - camera.y) / zoom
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
      edit((base) => {
        const current = base.placements.find((item) => item.url === url);
        if (!current && base.placements.length >= boardLimit) return base;
        const placement: ImagePlacement = {
          ...current,
          url,
          ...next,
          space: 'canvas',
        };
        return {
          ...base,
          placements: current
            ? base.placements.map((item) =>
                item === current ? placement : item
              )
            : [...base.placements, placement],
        };
      });
    }
    selectObject(url);
    setImagesOpen(false);
  }

  return (
    <div
      ref={area}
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
            (event.clientX - bounds.left - bounds.width / 2 - pan.position.x) /
              zoom,
            (event.clientY - bounds.top - sheetTop - pan.position.y) / zoom
          )
        );
      }}
    >
      <button
        ref={panHandle}
        type="button"
        data-sight-pan
        aria-label="Pan canvas with arrow keys or drag the background; hold Shift to select an area"
        className="absolute inset-0 cursor-grab touch-none focus-visible:inset-ring-2 focus-visible:inset-ring-ring active:cursor-grabbing"
        {...pan.handlers}
        onClick={(event) => {
          if (!marqueeClick.current) pan.click(event, () => selectObject(null));
          marqueeClick.current = false;
        }}
        onPointerDown={(event) => {
          marqueeClick.current = false;
          if (event.shiftKey && event.button === 0) {
            const bounds = event.currentTarget.getBoundingClientRect();
            const x = event.clientX - bounds.left;
            const y = event.clientY - bounds.top;
            marqueeStart.current = { x, y, pointer: event.pointerId };
            setMarquee({ x, y, endX: x, endY: y });
            event.currentTarget.setPointerCapture(event.pointerId);
          } else {
            if (event.button === 1) event.preventDefault();
            pan.handlers.onPointerDown(event);
          }
        }}
        onPointerMove={(event) => {
          const start = marqueeStart.current;
          if (start?.pointer === event.pointerId) {
            const bounds = event.currentTarget.getBoundingClientRect();
            setMarquee({
              ...start,
              endX: event.clientX - bounds.left,
              endY: event.clientY - bounds.top,
            });
          } else pan.handlers.onPointerMove(event);
        }}
        onPointerUp={(event) => {
          const start = marqueeStart.current;
          if (start?.pointer !== event.pointerId) {
            pan.handlers.onPointerUp(event);
            return;
          }
          marqueeStart.current = null;
          setMarquee(null);
          marqueeClick.current = true;
          const bounds = event.currentTarget.getBoundingClientRect();
          const x = bounds.left + start.x;
          const y = bounds.top + start.y;
          const hits = [
            ...(area.current?.querySelectorAll<HTMLElement>(
              '[data-sight-object]'
            ) ?? []),
          ].flatMap((item) => {
            const rect = item.getBoundingClientRect();
            const hit =
              rect.left <= Math.max(x, event.clientX) &&
              rect.right >= Math.min(x, event.clientX) &&
              rect.top <= Math.max(y, event.clientY) &&
              rect.bottom >= Math.min(y, event.clientY);
            return hit && item.dataset.sightObject
              ? [item.dataset.sightObject]
              : [];
          });
          setSelected(hits[0] ?? null);
          setExtra(hits.slice(1));
        }}
        onLostPointerCapture={(event) => {
          if (marqueeStart.current?.pointer === event.pointerId) {
            marqueeStart.current = null;
            setMarquee(null);
          }
          pan.handlers.onLostPointerCapture(event);
        }}
      />
      <div
        aria-hidden="true"
        className="sight-moving-grid pointer-events-none absolute inset-0"
        style={{
          backgroundPosition: `${pan.position.x}px ${pan.position.y}px`,
          opacity: Math.min(1, zoom * 1.4),
        }}
      />
      <div
        ref={bindAnchor}
        className="sight-canvas-anchor pointer-events-none absolute right-0"
      />
      <div className="sight-canvas-anchor pointer-events-none absolute right-0">
        <div
          className={cn(
            'absolute left-1/2 origin-top-left',
            view.fit === fitRequest &&
              view.smooth &&
              pan.position === camera &&
              'sight-camera-ease'
          )}
          style={{
            top: sheetTop,
            translate: `${pan.position.x}px ${pan.position.y}px`,
            scale: zoom,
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
            {frameContext(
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
                onClick={(event) => selectObject('sheet', event.shiftKey)}
                {...move.handlers}
              >
                <GripHorizontal className="size-4" /> {frameLabel}
              </button>
            )}
            <div
              data-sight-object="sheet"
              className={cn('sight-artboard shadow-sight-surface', {
                'pointer-events-auto': !libraryDrag,
                'ring-2 ring-primary': sheetSelected,
                'sight-artboard-busy': pending,
                'sight-artboard-reveal': reveal,
              })}
            >
              {renderSheet(sheetScale, sheetSurface)}
            </div>
            {sheetSelected && objectSelected ? (
              <>
                <div
                  aria-hidden="true"
                  className="sight-selection-handles"
                  style={{ height: viewportHeight * sheetScale }}
                />
                <div className="sight-frame-actions pointer-events-auto absolute top-full left-1/2 z-20 mt-2 w-max -translate-x-1/2">
                  {frameTools}
                </div>
              </>
            ) : null}
            {frameSchemes?.(
              Boolean(frameTools && sheetSelected && objectSelected)
            )}
          </div>
          {items.map((item) => (
            <ImageTile
              key={item.url}
              item={item}
              title={assets.get(item.url) || 'Generated image'}
              active={item === active || extra.includes(item.url)}
              busy={busy}
              zoom={zoom}
              select={(extend) => selectObject(item.url, extend)}
              move={(next) =>
                editPhoto(item.url, (photo) => ({
                  ...photo,
                  ...next,
                  space: 'canvas',
                }))
              }
            />
          ))}
        </div>
      </div>
      {marquee ? (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute z-30 border border-primary bg-primary/15"
          style={{
            left: Math.min(marquee.x, marquee.endX),
            top: Math.min(marquee.y, marquee.endY),
            width: Math.abs(marquee.endX - marquee.x),
            height: Math.abs(marquee.endY - marquee.y),
          }}
        />
      ) : null}
      <div className="sight-canvas-controls absolute right-3 z-30 flex flex-wrap items-center justify-end gap-2 sm:right-5">
        <span
          role="status"
          className="absolute right-0 bottom-full mb-1 rounded-md bg-card px-2 py-1 text-xs whitespace-nowrap text-muted-foreground empty:sr-only"
        >
          {board.isPending
            ? 'Opening arrangement…'
            : saving
              ? 'Saving arrangement…'
              : saved
                ? 'Arrangement saved'
                : ''}
        </span>
        {board.isError && !arrangement ? (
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
        {active && objectSelected ? (
          <Button
            size="icon-sm"
            variant="outline"
            className="bg-card"
            title="Remove image from canvas"
            aria-label="Remove selected image from canvas"
            disabled={busy}
            onClick={() => {
              editPhoto(active.url, () => null);
              selectObject(null);
              panHandle.current?.focus({ preventScroll: true });
            }}
          >
            <X />
          </Button>
        ) : null}
        {(sheetSelected || active) && objectSelected ? (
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
        <div
          hidden={picturesSlot !== undefined}
          className="flex items-center gap-0.5 rounded-lg border bg-card px-1"
          role="group"
          aria-label="Canvas zoom"
        >
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label="Zoom out"
            title="Zoom out"
            disabled={zoom <= minZoom}
            onClick={() =>
              zoomAt(zoom / 1.25, 0, (viewportHeight * fitScale) / 2, true)
            }
          >
            <Minus />
          </Button>
          <output
            className="min-w-11 text-center text-xs tabular-nums"
            aria-label="Canvas zoom percentage"
          >
            {Math.round(zoom * 100)}%
          </output>
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label="Zoom in"
            title="Zoom in"
            disabled={zoom >= 4}
            onClick={() =>
              zoomAt(zoom * 1.25, 0, (viewportHeight * fitScale) / 2, true)
            }
          >
            <Plus />
          </Button>
        </div>
        {picturesSlot === undefined && (
          <Button
            size="sm"
            variant="outline"
            className="bg-card"
            aria-label="Fit design to canvas"
            title="Fit and center the design sheet"
            disabled={waiting}
            onClick={fitSheet}
          >
            Fit
          </Button>
        )}
        {(() => {
          const library = (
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
                    size={picturesSlot === undefined ? 'sm' : 'xl'}
                    variant="ghost"
                    aria-label="Pictures"
                  />
                }
              >
                <Images /> Pictures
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
                        .slice(
                          visiblePage * pageSize,
                          (visiblePage + 1) * pageSize
                        )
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
          );
          return picturesSlot === undefined
            ? library
            : picturesSlot
              ? createPortal(library, picturesSlot)
              : null;
        })()}
      </div>
    </div>
  );
}
