import { cn } from 'cn';

import type { OutlineRow } from '@/lib/deck';
import { compositionInfo } from '@/lib/deck-compositions';

export function PlanSketch({
  composition,
  className,
}: {
  composition: OutlineRow['composition'];
  className?: string;
}) {
  const shape = compositionInfo(composition)?.[2];
  const center = ['statement', 'divider-slide', 'quotation'].includes(
    composition ?? ''
  );
  const grid = [
    'icon-cards',
    'figures',
    'process',
    'timeline',
    'bento',
    'photo-grid',
    'team',
    'before-after',
  ].includes(composition ?? '');
  return (
    <div
      aria-hidden="true"
      className={cn(
        'flex aspect-video items-stretch gap-2 rounded-md border bg-muted/50 p-3',
        className
      )}
    >
      <div
        className={cn('flex min-w-0 flex-1 flex-col justify-center gap-2', {
          'items-center': center,
          'items-start': !center,
        })}
      >
        <span className="h-1 w-6 rounded-full bg-primary/65" />
        <span className="h-2 w-3/4 rounded-sm bg-foreground/55" />
        {grid ? (
          <span className="grid w-full grid-cols-3 items-stretch gap-1">
            {[0, 1, 2].map((index) => (
              <span
                key={index}
                className={cn('rounded-sm border bg-background', {
                  'h-2':
                    composition === 'timeline' || composition === 'process',
                  'h-5':
                    composition !== 'timeline' && composition !== 'process',
                })}
              />
            ))}
          </span>
        ) : composition === 'comparison' || composition === 'chart' ? (
          <span className="grid w-full grid-cols-3 items-end gap-1">
            <span className="h-2 border bg-background" />
            <span className="h-4 border bg-background" />
            <span className="h-5 border bg-background" />
          </span>
        ) : (
          <>
            <span className="h-1 w-4/5 rounded-full bg-muted-foreground/45" />
            <span className="h-1 w-1/2 rounded-full bg-muted-foreground/45" />
          </>
        )}
      </div>
      {shape && <span className="w-2/5 rounded-sm border bg-muted" />}
    </div>
  );
}
