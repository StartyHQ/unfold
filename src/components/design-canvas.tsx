import { ExternalLink } from 'lucide-react';
import { DesignWait } from '@/components/design-wait';
import { Button, buttonVariants } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import type { useCapabilityJob } from '@/hooks/use-capability-job';
import { useDesignAccess } from '@/hooks/use-design-access';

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
  const { paid } = useDesignAccess();
  const image = current?.status === 'done' ? mockupOf(current) : null;
  const recent = runs
    .filter((run) => run.jobId !== currentId && run.status === 'done')
    .flatMap((run) => {
      const media = mockupOf(run);
      return media ? [{ id: run.jobId, ...media }] : [];
    });
  return (
    <div className="flex min-w-0 flex-col">
      <section aria-labelledby="canvas-title" className="flex flex-1 flex-col">
        <div className="mb-3 flex min-h-8 flex-wrap items-center justify-between gap-x-3 gap-y-1">
          <h2 id="canvas-title" className="font-heading text-lg font-medium">
            Previous PNG mockups
          </h2>
          {image && paid ? (
            <a
              href={image.url}
              target="_blank"
              rel="noreferrer"
              className={buttonVariants({ variant: 'outline', size: 'sm' })}
            >
              Open PNG <ExternalLink aria-hidden="true" />
            </a>
          ) : (
            <span className="text-sm text-muted-foreground">Visual mockup</span>
          )}
        </div>
        {image ? (
          <div className="flex flex-1 items-center justify-center rounded-3xl border bg-sky-board sight-grid p-3 shadow-sight-bezel sm:p-5">
            <img
              key={image.url}
              src={image.url}
              width={image.width}
              height={image.height}
              alt="Interface mockup generated from your design prompt"
              className="h-auto max-h-[68svh] w-auto max-w-full rounded-lg border bg-card object-contain"
            />
          </div>
        ) : (
          <div className="grid min-h-52 flex-1 place-items-center px-4 py-8 text-center sm:min-h-64">
            {running ? (
              <DesignWait key={currentId} />
            ) : problem ? (
              <div>
                <p role="status" className="font-semibold">
                  Couldn’t check your previous mockups.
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
              <div>
                <p className="font-heading text-2xl leading-tight font-light tracking-tight">
                  No mockup on the canvas
                </p>
                <p className="mx-auto mt-2 max-w-60 text-sm text-muted-foreground">
                  New designs are made in HTML.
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
            {recent.map(({ id, url, width, height }, index) => {
              const preview = (
                <img
                  src={url}
                  loading="lazy"
                  width={width}
                  height={height}
                  alt={`Recent interface mockup ${index + 1}`}
                  className="max-h-full max-w-full object-contain"
                />
              );
              const frame =
                'flex aspect-4/3 items-center justify-center rounded-lg border bg-card p-2';
              return paid ? (
                <a
                  key={id}
                  href={url}
                  target="_blank"
                  rel="noreferrer"
                  className={`${frame} outline-none hover:border-sky-line focus-visible:ring-2 focus-visible:ring-ring`}
                >
                  {preview}
                </a>
              ) : (
                <div key={id} className={frame}>
                  {preview}
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
