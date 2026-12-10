import { useQuery } from '@tanstack/react-query';
import { BarChart3 } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { errorMessage } from '@/lib/public-error';
import { getSiteMetrics } from '@/lib/site-metrics.functions';

export function ProjectAnalytics({
  chat,
  viewerId,
}: {
  chat: string;
  viewerId: string;
}) {
  const [kind, setKind] = useState<'share' | 'site'>('share');
  const [open, setOpen] = useState(false);
  const metrics = useQuery({
    queryKey: ['project-site-metrics', viewerId, chat, kind],
    queryFn: () => getSiteMetrics({ data: { chat, kind } }),
    enabled: open,
    refetchInterval: open ? 10_000 : false,
    retry: false,
  });
  const data = metrics.data;
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        render={
          <Button
            variant="outline"
            size="sm"
            aria-label="Analytics"
            title="Analytics"
          />
        }
      >
        <BarChart3 aria-hidden="true" />
        <span className="hidden xl:inline">Analytics</span>
      </DialogTrigger>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-auto sm:max-w-xl">
        <DialogHeader className="pr-8">
          <DialogTitle>Analytics</DialogTitle>
          <DialogDescription>
            Last 30 days, in UTC. Your own signed-in visits aren’t counted.
          </DialogDescription>
        </DialogHeader>
        <Tabs
          value={kind}
          onValueChange={(value) =>
            setKind(value === 'site' ? 'site' : 'share')
          }
        >
          <TabsList aria-label="Analytics source">
            <TabsTrigger value="share">Share link</TabsTrigger>
            <TabsTrigger value="site">Published site</TabsTrigger>
          </TabsList>
        </Tabs>
        {metrics.isPending ? (
          <div className="grid grid-cols-2 items-stretch gap-2">
            <Skeleton className="h-20" />
            <Skeleton className="h-20" />
          </div>
        ) : metrics.isError ? (
          <div className="grid justify-items-start gap-2">
            <p role="alert">{errorMessage(metrics.error)}</p>
            <Button
              variant="outline"
              loading={metrics.isFetching}
              onClick={() => void metrics.refetch()}
            >
              Try again
            </Button>
          </div>
        ) : (
          data && (
            <div className="grid gap-4">
              <dl className="grid grid-cols-2 items-stretch divide-x rounded-lg border">
                <Metric label="Views" value={data.views.toLocaleString('en')} />
                <Metric
                  label="Daily visitors"
                  value={data.visitors.toLocaleString('en')}
                />
              </dl>
              {!data.views && (
                <p className="text-muted-foreground">
                  No visits recorded yet for this link.
                </p>
              )}
              {data.details ? (
                <>
                  <dl className="grid grid-cols-2 items-stretch divide-x rounded-lg border">
                    <Metric
                      label="Avg. active time"
                      value={`${data.details.time}s`}
                    />
                    <Metric
                      label="Avg. scroll depth"
                      value={`${data.details.depth}%`}
                    />
                  </dl>
                  {data.details.section > 0 && (
                    <p className="text-xs text-muted-foreground">
                      Furthest recorded section: {data.details.section}
                    </p>
                  )}
                  <div className="grid items-start gap-4 sm:grid-cols-3">
                    <Breakdown
                      title="Top clicks"
                      items={data.details.clicks}
                      format={(key) =>
                        `${key.startsWith('l') ? 'Link' : 'Button'} ${key.slice(1)}`
                      }
                    />
                    <Breakdown
                      title="Referrers"
                      items={data.details.referrers}
                      format={(key) => key || 'Direct or unknown'}
                    />
                    <Breakdown title="Devices" items={data.details.devices} />
                  </div>
                </>
              ) : (
                <p className="text-xs text-muted-foreground">
                  Your Free plan shows views and daily visitors.
                </p>
              )}
            </div>
          )
        )}
      </DialogContent>
    </Dialog>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="grid gap-1 p-3">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="text-2xl font-medium tabular-nums">{value}</dd>
    </div>
  );
}

function Breakdown({
  title,
  items,
  format = (value) => value,
}: {
  title: string;
  items: { name: string; count: number }[];
  format?: (value: string) => string;
}) {
  return (
    <section className="min-w-0">
      <h3 className="mb-1 font-medium">{title}</h3>
      {items.length ? (
        <dl className="divide-y">
          {items.map(({ name, count }) => (
            <div
              key={name}
              className="flex items-start justify-between gap-2 py-1.5 text-xs"
            >
              <dt className="min-w-0 wrap-anywhere">{format(name)}</dt>
              <dd className="tabular-nums">{count}</dd>
            </div>
          ))}
        </dl>
      ) : (
        <p className="text-xs text-muted-foreground">None yet</p>
      )}
    </section>
  );
}
