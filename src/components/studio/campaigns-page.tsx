import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { ArrowUp, Camera, Megaphone, Music2 } from 'lucide-react';
import { cn } from 'cn';
import { Link } from '@tanstack/react-router';
import { useRef, useState } from 'react';

import { Reveal } from '@/components/reveal';
import { ProductSidebar } from '@/components/studio/product-sidebar';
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
import { CampaignSketch } from './campaign-sketch';

export function CampaignsPage({
  viewerId,
  embedded = false,
}: {
  viewerId: string;
  embedded?: boolean;
}) {
  const [expanded, setExpanded] = useState(true);
  const [filter, setFilter] = useState('');
  const [site, setSite] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const [selected, setSelected] = useState<Platform[]>(defaultPlatforms);
  const input = useRef<HTMLInputElement>(null);
  const client = useQueryClient();
  const navigate = useNavigate();
  const projects = useQuery({
    ...campaignsQuery(viewerId),
    enabled: !embedded,
  });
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
  const content = (
    <div
      className={
        embedded
          ? 'calm-launcher min-w-0'
          : 'campaign-workbench min-h-dvh min-w-0 px-5 py-10 sm:px-10 sm:pt-20 xl:px-14 xl:pt-24'
      }
    >
      <div className="mx-auto w-full max-w-[74rem] space-y-14 lg:space-y-24">
        <Reveal className="mx-auto w-full max-w-[46rem]">
          <form
            className="grid gap-5 sm:gap-7"
            onSubmit={(event) => {
              event.preventDefault();
              start.mutate();
            }}
          >
            <h1 className="calm-heading sm:text-center">
              <label htmlFor="campaign-site">What’s your website?</label>
            </h1>
            <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 rounded-2xl bg-secondary p-2">
              <Input
                ref={input}
                inputMode="url"
                autoComplete="url"
                id="campaign-site"
                placeholder="yourbusiness.com"
                required
                disabled={start.isPending}
                maxLength={2000}
                value={site}
                onChange={(event) => setSite(event.target.value)}
                className="h-12 min-w-0 border-transparent bg-transparent px-4 text-base sm:h-14 sm:text-xl"
              />
              <Button
                type="submit"
                size="icon-xl"
                aria-label="Get ideas"
                loading={start.isPending}
              >
                <ArrowUp />
              </Button>
              <fieldset className="col-span-2 px-1">
                <legend className="sr-only">Platforms</legend>
                <div className="flex flex-wrap items-center gap-1.5">
                  {platformIds.map((platform) => (
                    <Button
                      key={platform}
                      size="icon-xl"
                      variant="ghost"
                      aria-label={platforms[platform]}
                      title={platforms[platform]}
                      className={cn(
                        selected.includes(platform)
                          ? 'bg-accent text-ring'
                          : 'text-muted-foreground'
                      )}
                      aria-pressed={selected.includes(platform)}
                      disabled={start.isPending}
                      onClick={() =>
                        setSelected((current) =>
                          current.includes(platform)
                            ? current.filter((item) => item !== platform)
                            : [...current, platform]
                        )
                      }
                    >
                      {platform === 'instagram' ? (
                        <Camera aria-hidden />
                      ) : platform === 'tiktok' ? (
                        <Music2 aria-hidden />
                      ) : (
                        <span aria-hidden>
                          {platform === 'linkedin'
                            ? 'in'
                            : platform === 'facebook'
                              ? 'f'
                              : 'X'}
                        </span>
                      )}
                    </Button>
                  ))}
                </div>
              </fieldset>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-4">
              <label className="flex min-h-11 items-center gap-2 text-sm text-muted-foreground">
                <input
                  type="checkbox"
                  className="size-4 shrink-0 accent-primary focus-visible:outline-2 focus-visible:outline-ring active:opacity-80 disabled:opacity-50"
                  checked={confirmed}
                  disabled={start.isPending}
                  onChange={(event) => setConfirmed(event.target.checked)}
                  required
                />
                I can use this site’s content
              </label>
            </div>
            {start.isError && (
              <p role="alert" className="text-sm text-destructive">
                {errorMessage(start.error)}
              </p>
            )}
          </form>
        </Reveal>
        {!embedded && (
          <section aria-labelledby="your-campaigns">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <h2
                id="your-campaigns"
                className="font-heading text-xl font-medium tracking-tight"
              >
                Your campaigns
              </h2>
            </div>
            {projects.isPending ? (
              <div className="grid items-stretch gap-5 sm:grid-cols-2">
                <Skeleton className="aspect-video" />
                <Skeleton className="aspect-video" />
              </div>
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
              <div className="grid items-stretch gap-x-6 gap-y-7 sm:grid-cols-2">
                {matches.map((entry) => (
                  <Link
                    key={entry.chat}
                    className="group block min-w-0 rounded-xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"
                    to="/studio/campaigns/$campaignId"
                    params={{ campaignId: entry.chat }}
                  >
                    {'cover' in entry && entry.cover.length && entry.kit ? (
                      <div
                        className="grid aspect-[9/4] items-stretch gap-0.5 overflow-hidden rounded-xl border bg-border"
                        style={{
                          gridTemplateColumns: `repeat(${entry.cover.length}, minmax(0, 1fr))`,
                        }}
                      >
                        {entry.cover.map(({ idea, image, position }) =>
                          image ? (
                            <img
                              key={position}
                              src={image}
                              width={560}
                              height={320}
                              alt={idea.hook}
                              loading="lazy"
                              className="size-full min-h-0 object-cover"
                            />
                          ) : (
                            <CampaignSketch
                              key={position}
                              idea={idea}
                              kit={entry.kit!}
                              index={position - 1}
                            />
                          )
                        )}
                      </div>
                    ) : (
                      <div className="flex items-center gap-3 rounded-xl border bg-card p-4">
                        <Megaphone className="size-4" />
                        <span className="text-sm font-medium">
                          {'cover' in entry
                            ? 'Open campaign'
                            : 'Open saved campaign'}
                        </span>
                      </div>
                    )}
                    <p className="mt-2 truncate text-sm font-medium group-hover:underline">
                      {entry.title}
                    </p>
                  </Link>
                ))}
              </div>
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
    </div>
  );
  return embedded ? (
    content
  ) : (
    <ProductSidebar
      product={campaignsProduct}
      projects={projects}
      filter={filter}
      setFilter={setFilter}
      expanded={expanded}
      setExpanded={setExpanded}
      onNew={focusNew}
    >
      {content}
    </ProductSidebar>
  );
}
