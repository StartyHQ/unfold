import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { Megaphone, Plus } from 'lucide-react';
import { useRef, useState } from 'react';

import { Reveal } from '@/components/reveal';
import { ProductSidebar } from '@/components/studio/product-sidebar';
import { ProjectCard, ProjectGrid } from '@/components/studio/project-cards';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import {
  defaultPlatforms,
  ideaStartInput,
  platformIds,
  platforms,
  type Platform,
} from '@/lib/campaign-ideas';
import { beginIdeaCampaign } from '@/lib/campaign-ideas.functions';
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
  const [selected, setSelected] = useState<Platform[]>(defaultPlatforms);
  const input = useRef<HTMLInputElement>(null);
  const client = useQueryClient();
  const navigate = useNavigate();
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
      if (!confirmed)
        throw new PublicError(
          'Confirm that you’re allowed to use this website’s content.'
        );
      if (!selected.length)
        throw new PublicError('Choose at least one platform.');
      const data = ideaStartInput.safeParse({
        website,
        confirmed,
        platforms: selected,
      });
      if (!data.success)
        throw new PublicError('Enter a shorter website address.');
      return beginIdeaCampaign({ data: data.data });
    },
    onSuccess: async ({ id }) => {
      setSite('');
      setConfirmed(false);
      setSelected(defaultPlatforms);
      void client.invalidateQueries({
        queryKey: campaignsQuery(viewerId).queryKey,
      });
      await navigate({
        to: '/studio/campaigns/$campaignId',
        params: { campaignId: id },
      });
    },
  });
  function focusNew() {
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
                  Get post ideas
                </Button>
              </div>
              <fieldset className="space-y-2">
                <legend className="mb-2 text-sm font-medium">Platforms</legend>
                <div className="flex flex-wrap items-center gap-2">
                  {platformIds.map((platform) => (
                    <Button
                      key={platform}
                      size="sm"
                      variant={
                        selected.includes(platform) ? 'secondary' : 'outline'
                      }
                      aria-pressed={selected.includes(platform)}
                      disabled={start.isPending}
                      className={
                        selected.includes(platform)
                          ? 'ring-1 ring-primary'
                          : undefined
                      }
                      onClick={() =>
                        setSelected((current) =>
                          current.includes(platform)
                            ? current.filter((item) => item !== platform)
                            : [...current, platform]
                        )
                      }
                    >
                      {platforms[platform]}
                    </Button>
                  ))}
                </div>
              </fieldset>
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
              <p className="text-xs text-muted-foreground">
                Ideas are free. You only use credits when you generate an image
                or video.
              </p>
              {start.isError && (
                <p role="alert" className="text-sm text-destructive">
                  {errorMessage(start.error)}
                </p>
              )}
            </form>
          </Reveal>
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
        </div>
      </main>
    </ProductSidebar>
  );
}
