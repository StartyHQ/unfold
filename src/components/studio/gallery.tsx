/**
 * <GalleryFilters layout="column" query={query} onQueryChange={setQuery} value={filters} onValueChange={setFilters}
 *   groups={[{ id: 'kind', label: 'Category', options: [{ value: 'apps', label: 'Apps', count: 146 }] }]}
 *   results={shown.length}>
 *   <ul className="grid grid-cols-1 items-start gap-x-6 gap-y-8 sm:grid-cols-2 xl:grid-cols-3">
 *     {shown.map((t) => (
 *       <li key={t.id}>
 *         <TemplateCard kind="app" title={t.title} description={t.summary} cover={t.cover} tag="Apps"
 *           meta={[{ icon: Copy, text: '869K', label: '869K remixes' }]}
 *           render={<Link to="/templates/$id" params={{ id: t.id }} />} />
 *       </li>
 *     ))}
 *   </ul>
 * </GalleryFilters>
 * Image tools: kind="image", 4 or 5 columns with gap-4.
 * A card without a cover is a text card; its grid drops items-start so cards share one height:
 *   <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
 * <TemplateDetail title={t.title} description={t.summary} back={<BackLink />} meta={[{ text: 'By Studio Nord' }]}
 *   devices preview={<iframe src={t.previewUrl} title={`${t.title} preview`} className="size-full" />}
 *   details={[{ label: 'Designed for', items: t.audience }]} onUse={() => use.mutate(t.id)} busy={use.isPending} />
 */
import type { LucideIcon } from 'lucide-react';
import type { MouseEvent, ReactNode } from 'react';
import { mergeProps } from '@base-ui/react/merge-props';
import { ToggleGroup as ToggleGroupPrimitive } from '@base-ui/react/toggle-group';
import { useRender } from '@base-ui/react/use-render';
import { cn } from 'cn';
import { MonitorIcon, SearchIcon, SmartphoneIcon, XIcon } from 'lucide-react';
import { useId, useRef, useState } from 'react';

import { Button } from '@/components/ui/button';
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from '@/components/ui/input-group';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';

export type TemplateMeta = { icon?: LucideIcon; text: string; label?: string };

export type TemplateCardProps = Omit<
  useRender.ComponentProps<'button'>,
  'title' | 'children'
> & {
  title: string;
  description?: string;
  cover?: { src: string; width: number; height: number; alt?: string };
  kind?: keyof typeof SHAPES;
  tag?: string;
  meta?: TemplateMeta[];
};

export type FilterGroup = {
  id: string;
  label: string;
  options: { value: string; label: string; count?: number }[];
};

export type GalleryFiltersProps = {
  layout?: 'chips' | 'column';
  query: string;
  onQueryChange: (query: string) => void;
  placeholder?: string;
  groups?: FilterGroup[];
  value?: Record<string, string>;
  onValueChange?: (value: Record<string, string>) => void;
  results?: number;
  children: ReactNode;
  className?: string;
};

export type TemplateDetailProps = {
  title: string;
  description?: string;
  preview: ReactNode;
  devices?: boolean;
  meta?: TemplateMeta[];
  details?: { label: string; items: string[] }[];
  back?: ReactNode;
  onUse: () => void;
  actionLabel?: string;
  busy?: boolean;
  className?: string;
};

const SHAPES = {
  app: 'aspect-video',
  deck: 'aspect-video',
  video: 'aspect-video',
  image: 'aspect-[3/2]',
  avatar: 'aspect-square',
  voice: 'aspect-[4/3]',
  concept: 'aspect-4/3',
};
// Base UI swaps an empty toggle value for a random id, so "All" needs a real one.
const ALL = '*';
const FOCUS = 'outline-none focus-visible:ring-3 focus-visible:ring-ring/50';
const CHIP =
  'h-8 rounded-full px-3 text-[13px] text-muted-foreground hover:bg-muted hover:text-foreground aria-pressed:bg-accent aria-pressed:text-foreground';
const ROW =
  'h-8 w-full justify-start gap-2 rounded-md px-2 text-[13px] font-normal text-muted-foreground hover:bg-muted hover:text-foreground aria-pressed:bg-transparent aria-pressed:font-medium aria-pressed:text-foreground';
const numbers = new Intl.NumberFormat('en-US');

export function TemplateCard({
  title,
  description,
  cover,
  kind = 'app',
  tag,
  meta,
  render,
  ref,
  className,
  ...props
}: TemplateCardProps) {
  const body = cover ? (
    <>
      <span
        className={cn(
          'relative block overflow-hidden rounded-lg bg-muted ring-1 ring-foreground/8',
          SHAPES[kind]
        )}
      >
        <img
          src={cover.src}
          width={cover.width}
          height={cover.height}
          alt={cover.alt ?? ''}
          loading="lazy"
          decoding="async"
          draggable={false}
          className="size-full object-cover"
        />
        {tag ? (
          <span className="absolute bottom-2 left-2 rounded-md bg-black/55 px-1.5 text-xs leading-5 font-medium text-white backdrop-blur-sm">
            {tag}
          </span>
        ) : null}
      </span>
      <span className="flex flex-col gap-0.5 px-0.5">
        <span className="text-sm font-medium">{title}</span>
        {description ? (
          <span className="text-[13px] text-muted-foreground">
            {description}
          </span>
        ) : null}
        {meta ? <MetaLine meta={meta} className="mt-1" /> : null}
      </span>
    </>
  ) : (
    <>
      <span className="truncate text-[15px] font-medium">{title}</span>
      {description ? (
        <span className="line-clamp-2 text-[13px] text-muted-foreground">
          {description}
        </span>
      ) : null}
      {meta ? <MetaLine meta={meta} className="mt-auto pt-3" /> : null}
    </>
  );

  return useRender({
    defaultTagName: 'button',
    render,
    ref,
    props: mergeProps<'button'>(
      {
        type: render ? undefined : 'button',
        className: cn(
          'flex w-full flex-col text-left transition-colors duration-150 hover:bg-muted',
          FOCUS,
          cover
            ? '-m-2 w-[calc(100%+1rem)] gap-2.5 rounded-xl p-2'
            : 'h-full gap-1 rounded-xl p-4 ring-1 ring-foreground/8',
          className
        ),
        children: body,
      },
      props
    ),
  });
}

export function GalleryFilters({
  layout = 'chips',
  query,
  onQueryChange,
  placeholder = 'Search templates',
  groups = [],
  value = {},
  onValueChange,
  results,
  children,
  className,
}: GalleryFiltersProps) {
  const input = useRef<HTMLInputElement>(null);
  const term = query.trim();
  const narrowed = term !== '' || Object.keys(value).length > 0;

  const pick = (group: string, option: string | undefined) => {
    const next = { ...value };
    if (option === undefined || option === ALL) delete next[group];
    else next[group] = option;
    onValueChange?.(next);
  };
  // Keyboard and screen-reader clicks have detail 0; after a tap, focusing would open the phone keyboard.
  const backToSearch = (event: MouseEvent) => {
    if (event.detail === 0) input.current?.focus();
  };
  const clear = (event: MouseEvent) => {
    onQueryChange('');
    onValueChange?.({});
    backToSearch(event);
  };

  const search = (
    <InputGroup
      className={cn('h-9 bg-background', { 'md:w-72': layout === 'chips' })}
    >
      <InputGroupAddon>
        <SearchIcon strokeWidth={1.75} />
      </InputGroupAddon>
      <InputGroupInput
        ref={input}
        type="search"
        value={query}
        onChange={(event) => onQueryChange(event.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
        enterKeyHint="search"
        className="[&::-webkit-search-cancel-button]:appearance-none"
      />
      {query ? (
        <InputGroupAddon align="inline-end">
          <InputGroupButton
            size="icon-xs"
            aria-label="Clear search"
            onClick={() => {
              onQueryChange('');
              input.current?.focus();
            }}
          >
            <XIcon strokeWidth={1.75} />
          </InputGroupButton>
        </InputGroupAddon>
      ) : null}
    </InputGroup>
  );

  const chips =
    groups.length > 0 ? (
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        {groups.map((group) => (
          <ToggleGroup
            key={group.id}
            aria-label={group.label}
            value={[value[group.id] ?? ALL]}
            onValueChange={([next]) => pick(group.id, next)}
            spacing={1}
            className="-m-1 w-auto [scrollbar-width:none] items-center overflow-x-auto p-1"
          >
            {withAll(group).map((option) => (
              <ToggleGroupItem
                key={option.value}
                value={option.value}
                className={CHIP}
              >
                {option.label}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        ))}
      </div>
    ) : null;

  const shown =
    results === 0 && narrowed ? (
      <div className="flex min-w-0 flex-col items-center gap-3 rounded-2xl border bg-card/85 px-4 py-12 text-center">
        <p className="max-w-full text-sm wrap-anywhere text-muted-foreground">
          {term
            ? `Nothing matches “${term}”.`
            : 'Nothing matches these filters.'}
        </p>
        <Button variant="outline" size="sm" onClick={clear}>
          Show all
        </Button>
      </div>
    ) : (
      children
    );

  if (layout === 'chips') {
    return (
      <div className={cn('flex flex-col gap-6', className)}>
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div className="md:order-last">{search}</div>
          {chips}
        </div>
        {shown}
      </div>
    );
  }

  const active = groups.flatMap((group) => {
    const option = group.options.find((item) => item.value === value[group.id]);
    return option ? [{ group: group.id, label: option.label }] : [];
  });

  return (
    <div
      className={cn(
        'flex flex-col gap-4 md:flex-row md:items-start md:gap-10',
        className
      )}
    >
      <aside
        aria-label="Filters"
        className="flex flex-col gap-4 md:sticky md:top-5 md:-mx-3 md:-my-1 md:max-h-[calc(100svh-2.5rem)] md:w-62 md:shrink-0 md:gap-6 md:overflow-y-auto md:px-3 md:py-1"
      >
        {search}
        <div className="md:hidden">{chips}</div>
        {groups.map((group) => (
          <ColumnGroup
            key={group.id}
            group={group}
            selected={value[group.id] ?? ALL}
            onPick={(option) => pick(group.id, option)}
          />
        ))}
      </aside>
      <div className="flex min-w-0 flex-1 flex-col gap-4">
        {results !== undefined || active.length > 0 ? (
          <div className="flex min-h-8 flex-wrap items-center gap-2">
            {results !== undefined ? (
              <p className="mr-1 text-[13px] font-medium tabular-nums">
                {numbers.format(results)} {results === 1 ? 'result' : 'results'}
              </p>
            ) : null}
            {active.map((item) => (
              <Button
                key={item.group}
                variant="secondary"
                size="sm"
                aria-label={`Remove filter ${item.label}`}
                onClick={(event) => {
                  pick(item.group, undefined);
                  backToSearch(event);
                }}
              >
                {item.label}
                <XIcon data-icon="inline-end" strokeWidth={1.75} />
              </Button>
            ))}
          </div>
        ) : null}
        {shown}
      </div>
    </div>
  );
}

function withAll(group: FilterGroup): FilterGroup['options'] {
  return [{ value: ALL, label: 'All' }, ...group.options];
}

// The ui ToggleGroup drops `orientation`, so up and down arrows need the primitive.
function ColumnGroup({
  group,
  selected,
  onPick,
}: {
  group: FilterGroup;
  selected: string;
  onPick: (option: string | undefined) => void;
}) {
  const id = useId();
  return (
    <div className="max-md:hidden">
      <p id={id} className="flex h-8 items-center text-[13px] font-medium">
        {group.label}
      </p>
      <ToggleGroupPrimitive
        aria-labelledby={id}
        orientation="vertical"
        value={[selected]}
        onValueChange={([next]) => onPick(next)}
        className="-mx-2 flex flex-col items-stretch"
      >
        {withAll(group).map((option) => (
          <ToggleGroupItem
            key={option.value}
            value={option.value}
            className={ROW}
          >
            <span className="truncate">{option.label}</span>
            {option.count !== undefined ? (
              <span className="ml-auto text-xs font-normal text-muted-foreground tabular-nums">
                {numbers.format(option.count)}
              </span>
            ) : null}
          </ToggleGroupItem>
        ))}
      </ToggleGroupPrimitive>
    </div>
  );
}

export function TemplateDetail({
  title,
  description,
  preview,
  devices = false,
  meta,
  details = [],
  back,
  onUse,
  actionLabel = 'Use template',
  busy = false,
  className,
}: TemplateDetailProps) {
  const [device, setDevice] = useState<'desktop' | 'phone'>('desktop');
  const use = (
    <Button size="lg" className="w-full" loading={busy} onClick={onUse}>
      {actionLabel}
    </Button>
  );

  return (
    <div
      data-fill
      className={cn(
        'flex h-full min-h-0 flex-1 flex-col bg-background',
        className
      )}
    >
      {back ? (
        <div className="flex h-12 shrink-0 items-center px-3">{back}</div>
      ) : null}
      <div
        className={cn(
          'flex min-h-0 flex-1 flex-col overflow-y-auto md:flex-row md:items-stretch md:overflow-hidden md:p-2',
          { 'md:pt-0': back }
        )}
      >
        <section
          aria-label="Preview"
          className="flex h-[60svh] shrink-0 flex-col items-center gap-4 bg-muted p-3 md:h-auto md:min-w-0 md:flex-1 md:shrink md:rounded-xl md:p-8"
        >
          {devices ? (
            <ToggleGroup
              aria-label="Preview size"
              value={[device]}
              onValueChange={(next) => {
                const [picked] = next;
                if (picked === 'desktop' || picked === 'phone')
                  setDevice(picked);
              }}
              spacing={0.5}
              className="h-9 rounded-lg bg-background p-0.5 ring-1 ring-foreground/8 max-md:hidden"
            >
              <ToggleGroupItem
                value="desktop"
                aria-label="Desktop"
                className="text-muted-foreground aria-pressed:text-foreground"
              >
                <MonitorIcon strokeWidth={1.75} />
              </ToggleGroupItem>
              <ToggleGroupItem
                value="phone"
                aria-label="Phone"
                className="text-muted-foreground aria-pressed:text-foreground"
              >
                <SmartphoneIcon strokeWidth={1.75} />
              </ToggleGroupItem>
            </ToggleGroup>
          ) : null}
          <div className="flex min-h-0 w-full flex-1 items-center-safe justify-center-safe">
            {devices ? (
              <div
                className={cn(
                  'h-full max-w-full overflow-hidden rounded-lg bg-background ring-1 ring-foreground/8 motion-safe:transition-[width] motion-safe:duration-200',
                  device === 'phone' ? 'w-[390px]' : 'w-full'
                )}
              >
                {preview}
              </div>
            ) : (
              preview
            )}
          </div>
        </section>
        <div className="flex flex-col gap-6 p-4 md:w-[340px] md:shrink-0 md:overflow-y-auto md:px-8 md:py-6">
          <div className="flex flex-col gap-3">
            <h1 className="font-heading text-2xl font-medium tracking-tight text-balance md:text-[28px] md:leading-tight">
              {title}
            </h1>
            {description ? (
              <p className="text-[15px]/6 text-pretty text-muted-foreground">
                {description}
              </p>
            ) : null}
            {meta ? <MetaLine meta={meta} className="text-[13px]" /> : null}
          </div>
          <div className="max-md:hidden">{use}</div>
          {details.map((section) => (
            <section key={section.label} className="flex flex-col gap-2">
              <h2 className="text-sm font-medium">{section.label}</h2>
              <ul className="flex list-disc flex-col gap-1.5 pl-4 text-sm text-muted-foreground">
                {section.items.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </div>
      <div className="shrink-0 p-4 pt-3 md:hidden">{use}</div>
    </div>
  );
}

function MetaLine({
  meta,
  className,
}: {
  meta: TemplateMeta[];
  className?: string;
}) {
  return (
    <span
      className={cn(
        'flex items-center gap-3 text-xs text-muted-foreground tabular-nums',
        className
      )}
    >
      {meta.map(({ icon: Icon, text, label }, index) => (
        <span key={index} className="flex min-w-0 items-center gap-1">
          {Icon ? (
            <Icon
              aria-hidden
              className="size-3.5 shrink-0"
              strokeWidth={1.75}
            />
          ) : null}
          <span aria-hidden={label ? true : undefined} className="truncate">
            {text}
          </span>
          {label ? <span className="sr-only">{label}</span> : null}
        </span>
      ))}
    </span>
  );
}
