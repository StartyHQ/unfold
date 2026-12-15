import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Megaphone, Plus } from 'lucide-react';
import { useRef, useState } from 'react';

import { Reveal } from '@/components/reveal';
import { WebsiteCampaignPanel } from '@/components/studio/website-campaign-panel';
import { ProductSidebar } from '@/components/studio/product-sidebar';
import { ProjectCard, ProjectGrid } from '@/components/studio/project-cards';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { websiteCampaignInput } from '@/lib/campaign-media';
import {
  beginWebsiteCampaign,
  websiteCampaignQuery,
} from '@/lib/campaign-media.functions';
import { campaignsQuery } from '@/lib/campaigns.functions';
import { campaignsProduct } from '@/lib/products';
import { PublicError, errorMessage } from '@/lib/public-error';

export function CampaignsPage({
  viewerId,
  expanded,
  setExpanded,
}: {
  viewerId: string;
  expanded: boolean;
  setExpanded: (value: boolean) => void;
}) {
  const [filter, setFilter] = useState('');
  const [site, setSite] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const [active, setActive] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const client = useQueryClient();
  const projects = useQuery(campaignsQuery(viewerId));
  const matches = (projects.data ?? []).filter(({ title }) =>
    title.toLowerCase().includes(filter.trim().toLowerCase())
  );
  const start = useMutation({
    mutationFn: async () => {
      const raw = site.trim();
      const website =
        raw && (/^[a-z][a-z\d+.-]*:\/\//i.test(raw) ? raw : `https://${raw}`);
      if (!URL.canParse(website) || new URL(website).protocol !== 'https:')
        throw new PublicError('Enter a valid HTTPS website address.');
      const data = websiteCampaignInput.safeParse({ website, confirmed });
      if (!data.success)
        throw new PublicError('Enter a shorter website address.');
      return beginWebsiteCampaign({ data: data.data });
    },
    onSuccess: ({ id }) => {
      setActive(id);
      void client.invalidateQueries({
        queryKey: campaignsQuery(viewerId).queryKey,
      });
    },
  });
  function focusNew() {
    setActive(null);
    setSite('');
    setConfirmed(false);
    start.reset();
    requestAnimationFrame(() => input.current?.focus());
  }
  return (
    <ProductSidebar
      product={campaignsProduct}
      projects={projects}
      filter={filter}
      setFilter={setFilter}
      expanded={expanded}
      setExpanded={setExpanded}
      onNew={focusNew}
    >
      <main className="sight-dash-main min-w-0 px-4 py-8 sm:px-8 sm:py-10">
        <div className="mx-auto w-full max-w-[72rem] space-y-8">
          <Reveal>
            <h1 className="mb-5 font-display text-3xl font-medium tracking-tight sm:text-4xl">
              Campaigns
            </h1>
            {active ? (
              <InlineCampaign
                key={active}
                viewerId={viewerId}
                id={active}
                onBack={focusNew}
              />
            ) : (
              <form
                className="grid max-w-3xl gap-3 rounded-2xl border bg-card p-4 sm:p-5"
                onSubmit={(event) => {
                  event.preventDefault();
                  start.mutate();
                }}
              >
                <label htmlFor="campaign-site" className="text-sm font-medium">
                  Business website
                </label>
                <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
                  <Input
                    ref={input}
                    inputMode="url"
                    autoComplete="url"
                    id="campaign-site"
                    placeholder="https://yourbusiness.com"
                    required
                    disabled={start.isPending}
                    maxLength={2000}
                    value={site}
                    onChange={(event) => setSite(event.target.value)}
                  />
                  <Button type="submit" size="lg" loading={start.isPending}>
                    Get post prompts
                  </Button>
                </div>
                <label className="flex items-center gap-2 text-sm text-muted-foreground">
                  <input
                    type="checkbox"
                    className="size-4 shrink-0 accent-primary focus-visible:outline-2 focus-visible:outline-ring active:opacity-80 disabled:opacity-50"
                    checked={confirmed}
                    disabled={start.isPending}
                    onChange={(event) => setConfirmed(event.target.checked)}
                    required
                  />
                  I have permission to use this website’s content.
                </label>
                {start.isError && (
                  <p role="alert" className="text-sm text-destructive">
                    {errorMessage(start.error)}
                  </p>
                )}
              </form>
            )}
          </Reveal>
          {!active && (
            <section aria-labelledby="your-campaigns">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <h2
                  id="your-campaigns"
                  className="font-heading text-xl font-medium tracking-tight"
                >
                  Your campaigns
                </h2>
                <Button variant="outline" size="sm" onClick={focusNew}>
                  <Plus /> New campaign
                </Button>
              </div>
              {projects.isPending ? (
                <ProjectGrid>
                  <Skeleton className="aspect-video" />
                  <Skeleton className="aspect-video" />
                </ProjectGrid>
              ) : projects.isError ? (
                <div className="flex flex-wrap items-center gap-2 text-sm">
                  <p role="alert">Couldn’t load campaigns.</p>
                  <Button
                    variant="outline"
                    size="sm"
                    loading={projects.isFetching}
                    onClick={() => void projects.refetch()}
                  >
                    Try again
                  </Button>
                </div>
              ) : matches.length ? (
                <ProjectGrid>
                  {matches.map((entry) => (
                    <ProjectCard
                      key={entry.chat}
                      link={{
                        to: '/studio/campaigns/$campaignId',
                        params: { campaignId: entry.chat },
                      }}
                      icon={Megaphone}
                      title={entry.title}
                      date={entry.edited.toISOString()}
                      cover={
                        <div className="absolute inset-0 grid place-items-center bg-card px-5 text-center">
                          <span className="line-clamp-2 min-w-0 font-display text-xl font-medium wrap-break-word">
                            {entry.title}
                          </span>
                        </div>
                      }
                    />
                  ))}
                </ProjectGrid>
              ) : (
                <p className="text-sm text-muted-foreground">
                  {filter.trim()
                    ? 'No campaigns match your search.'
                    : 'No saved campaigns yet.'}
                </p>
              )}
            </section>
          )}
        </div>
      </main>
    </ProductSidebar>
  );
}

function InlineCampaign({
  viewerId,
  id,
  onBack,
}: {
  viewerId: string;
  id: string;
  onBack: () => void;
}) {
  const query = useQuery(websiteCampaignQuery(viewerId, id));
  if (query.isPending) return <Skeleton className="h-48 w-full" />;
  if (!query.data)
    return (
      <div className="grid justify-items-start gap-3">
        <p role="alert" className="text-sm">
          Couldn’t open this campaign.
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            loading={query.isFetching}
            onClick={() => void query.refetch()}
          >
            Try again
          </Button>
          <Button size="sm" variant="ghost" onClick={onBack}>
            Back to campaigns
          </Button>
        </div>
      </div>
    );
  return (
    <WebsiteCampaignPanel
      board={query.data}
      viewerId={viewerId}
      onBack={onBack}
      onDelete={onBack}
      refreshFailed={query.isError}
      retryRefresh={() => void query.refetch()}
    />
  );
}
