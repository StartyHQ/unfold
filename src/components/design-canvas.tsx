import { cn } from 'cn';
import { ExternalLink } from 'lucide-react';
import { DesignWait } from '@/components/design-wait';
import { Button, buttonVariants } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import type { useCapabilityJob } from '@/hooks/use-capability-job';

type Job = NonNullable<ReturnType<typeof useCapabilityJob>['data']>;

function mockupOf(job: Job) {
  const url = job.outputs?.image_url ?? job.url;
  if (
    typeof url !== 'string' ||
    !URL.canParse(url) ||
    new URL(url).protocol !== 'https:'
  )
    return null;
  const width = Number(job.outputs?.width);
  const height = Number(job.outputs?.height);
  return {
    url,
    width: width > 0 && Number.isFinite(width) ? width : undefined,
    height: height > 0 && Number.isFinite(height) ? height : undefined,
  };
}

export function DesignCanvas({
  current,
  currentId,
  runs,
  running,
  checking,
  problem,
  refreshing,
  refresh,
}: {
  current?: Job;
  currentId?: string;
  runs: (Job & { jobId: string })[];
  running: boolean;
  checking: boolean;
  problem: boolean;
  refreshing: boolean;
  refresh: () => void;
}) {
  const image = current?.status === 'done' ? mockupOf(current) : null;
  const recent = runs
    .filter((run) => run.jobId !== currentId && run.status === 'done')
    .flatMap((run) => {
      const media = mockupOf(run);
      return media ? [{ id: run.jobId, ...media }] : [];
    });
  return (
    <div className="flex min-w-0 flex-col">
      <section
        aria-labelledby="canvas-title"
        className="flex flex-1 flex-col overflow-hidden rounded-3xl border bg-card shadow-sight-surface"
      >
        <div className="flex min-h-14 flex-wrap items-center justify-between gap-2 border-b border-sky-line/40 bg-landing-deep px-4 text-landing-paper sm:px-5">
          <h2 id="canvas-title" className="font-heading font-medium">
            Design canvas
          </h2>
          {image ? (
            <a
              href={image.url}
              target="_blank"
              rel="noreferrer"
              className={cn(
                buttonVariants({ variant: 'outline', size: 'sm' }),
                'text-foreground focus-visible:ring-landing-paper'
              )}
            >
              Open PNG <ExternalLink aria-hidden="true" />
            </a>
          ) : (
            <span className="text-xs text-sky-board">Visual mockup</span>
          )}
        </div>
        {image ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 bg-sky-board sight-grid p-3 shadow-sight-bezel sm:p-5">
            <img
              key={image.url}
              src={image.url}
              width={image.width}
              height={image.height}
              alt="Interface mockup generated from your design prompt"
              className="h-auto max-h-[68svh] w-auto max-w-full rounded-lg border bg-card object-contain"
            />
            <p
              role="status"
              className="text-center text-xs text-muted-foreground"
            >
              Open and save the PNG to place it in Figma as an image.
            </p>
          </div>
        ) : (
          <div className="grid min-h-72 flex-1 place-items-center bg-sky-board sight-grid px-4 py-8 text-center shadow-sight-bezel sm:min-h-116">
            {running ? (
              <DesignWait key={currentId} />
            ) : problem ? (
              <div>
                <p role="status" className="font-semibold">
                  Couldn’t check your designs.
                </p>
                <Button
                  size="lg"
                  variant="outline"
                  className="mt-3 bg-card"
                  loading={refreshing}
                  onClick={refresh}
                >
                  Check again
                </Button>
              </div>
            ) : current?.failed || current?.status === 'done' ? (
              <div role="status">
                <p className="text-lg font-semibold">No image was returned.</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  Review your prompt and generate again.
                </p>
              </div>
            ) : checking ? (
              <Skeleton
                aria-label="Checking recent designs"
                className="aspect-4/3 w-full max-w-96 border bg-card/65"
              />
            ) : (
              <div className="w-full max-w-96 rounded-2xl border bg-card/90 px-4 py-8 shadow-sight-surface">
                <div
                  aria-hidden="true"
                  className="mx-auto mb-4 h-1 w-8 rounded-full bg-signal"
                />
                <p className="font-heading text-2xl leading-tight font-light tracking-tight">
                  No mockup on the canvas
                </p>
                <p className="mx-auto mt-2 max-w-60 text-sm text-muted-foreground">
                  Generate from a prompt to see one screen here as a PNG.
                </p>
              </div>
            )}
          </div>
        )}
      </section>
      {recent.length > 0 && (
        <section aria-labelledby="recent-title" className="mt-6">
          <h2 id="recent-title" className="mb-3 text-base font-semibold">
            Recent designs
          </h2>
          <div className="grid grid-cols-2 items-stretch gap-3 sm:grid-cols-3">
            {recent.map(({ id, url, width, height }, index) => (
              <a
                key={id}
                href={url}
                target="_blank"
                rel="noreferrer"
                className="flex aspect-4/3 items-center justify-center rounded-lg border bg-card p-2 outline-none hover:border-sky-line focus-visible:ring-2 focus-visible:ring-ring"
              >
                <img
                  src={url}
                  loading="lazy"
                  width={width}
                  height={height}
                  alt={`Open recent interface mockup ${index + 1} as a PNG`}
                  className="max-h-full max-w-full object-contain"
                />
              </a>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
