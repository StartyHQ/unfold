import { useEffect, useRef } from 'react';
import { cn } from 'cn';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import type { getDeckWorkspace } from '@/lib/decks.functions';
import { DeckConversation } from './deck-conversation';
import { SlidePreview } from './deck-preview';

type Workspace = Awaited<ReturnType<typeof getDeckWorkspace>>;
type Run = NonNullable<Workspace['generation']>;

export function DeckMaking({
  run,
  outline,
  viewerId,
  chat,
  chatOpen,
  stopping,
  error,
  stop,
}: {
  run: Run;
  outline: Workspace['outline'];
  viewerId: string;
  chat: string;
  chatOpen: boolean;
  stopping: boolean;
  error: string;
  stop: () => void;
}) {
  const current =
    run.plan.find(({ slide }) => !slide) ??
    run.plan.find(({ pendingImage }) => pendingImage);
  const latest = run.plan.filter(({ slide }) => slide);
  const active = useRef<HTMLLIElement>(null);
  useEffect(() => {
    const reduce = window.matchMedia(
      '(prefers-reduced-motion: reduce)'
    ).matches;
    active.current?.scrollIntoView({
      block: 'nearest',
      behavior: reduce ? 'instant' : 'smooth',
    });
  }, [current?.n, latest.length]);
  return (
    <div
      className="deck-workbench sight-editor-body min-h-0 min-w-0 flex-1"
      data-panel={chatOpen ? 'open' : 'closed'}
    >
      <DeckConversation
        viewerId={viewerId}
        chat={chat}
        open={chatOpen}
        messages={outline?.conversation ?? []}
        placeholder="You can send changes when the slides are ready…"
        cost={`${run.reserved} credits reserved`}
        pending={false}
        pendingLabel=""
        disabled
        error={error}
        onSend={async () => {}}
        card={
          <section className="space-y-3 rounded-lg border bg-background p-3">
            <p className="font-medium">
              Outline · {run.plan.length} slides · Approved
            </p>
            <div
              className="space-y-2 text-xs text-muted-foreground"
              role="status"
              aria-live="polite"
            >
              {run.pickedLook && <p>Picked the look: {run.pickedLook}</p>}
              {latest.map(({ n, slide }) => (
                <p key={n}>
                  Created slide {n}: {slide?.title}
                </p>
              ))}
              {current && (
                <p className="deck-making-status font-medium">
                  {current.slide ? 'Making image for slide' : 'Creating slide'}{' '}
                  {current.n}…
                </p>
              )}
            </div>
            <Button
              size="sm"
              variant="outline"
              loading={stopping}
              onClick={stop}
              disabled={run.stopped}
            >
              Stop · keep finished slides
            </Button>
          </section>
        }
      />
      <section
        aria-label="Slides being made"
        className="sight-canvas flex min-h-0 min-w-0 flex-col"
      >
        <ol className="min-h-0 flex-1 space-y-5 overflow-y-auto p-4 sm:p-6">
          {run.plan.map(({ n, title, slide, pendingImage }, index) => {
            const selected = n === current?.n;
            if (!slide && !selected && index !== (current?.n ?? -1))
              return null;
            return (
              <li
                key={n}
                ref={selected ? active : undefined}
                className={cn(
                  'mx-auto max-w-[832px] overflow-hidden rounded-lg border bg-card',
                  { 'ring-5 ring-unfold-highlight-soft': selected }
                )}
              >
                {slide ? (
                  <SlidePreview
                    slide={slide}
                    look={run.look}
                    writing={pendingImage}
                    replay={slide.id === latest.at(-1)?.slide?.id}
                  />
                ) : selected ? (
                  <div
                    className={cn(
                      'grid aspect-video items-center gap-3 bg-card p-4 sm:gap-4 sm:p-10',
                      {
                        'grid-cols-[minmax(0,1fr)_40%]': pendingImage,
                      }
                    )}
                  >
                    <div className="min-w-0 space-y-3">
                      <p className="text-xs text-muted-foreground">Slide {n}</p>
                      <p className="line-clamp-2 font-heading text-base leading-tight font-semibold sm:text-3xl">
                        {title}
                        <span
                          className="deck-writing-caret"
                          aria-hidden="true"
                        />
                      </p>
                      <span className="inline-block rounded-sm bg-unfold-highlight-soft px-2 py-1 text-xs font-semibold">
                        AI writing
                      </span>
                    </div>
                    {pendingImage && (
                      <div className="flex min-h-16 flex-wrap items-center justify-center gap-1 rounded-md bg-muted p-2 text-center text-xs text-muted-foreground sm:gap-2 sm:p-3">
                        <Spinner className="motion-reduce:animate-none" />{' '}
                        Making image
                      </div>
                    )}
                  </div>
                ) : (
                  <p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">
                    Next · Slide {n}: {title}
                  </p>
                )}
              </li>
            );
          })}
        </ol>
        <ol
          aria-label="Generation progress"
          className="flex shrink-0 items-center gap-2 overflow-x-auto border-t bg-card p-2"
        >
          {run.plan.map(({ n, title, slide }) => (
            <li
              title={title}
              key={n}
              aria-current={n === current?.n ? 'step' : undefined}
              className={cn(
                'grid aspect-video w-16 shrink-0 place-items-center overflow-hidden rounded-sm border text-xs',
                {
                  'ring-2 ring-unfold-highlight-soft': n === current?.n,
                  'border-dashed text-muted-foreground':
                    !slide && n !== current?.n,
                }
              )}
            >
              {slide ? (
                <SlidePreview slide={slide} look={run.look} />
              ) : n === current?.n ? (
                <Spinner className="motion-reduce:animate-none" />
              ) : (
                n
              )}
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
