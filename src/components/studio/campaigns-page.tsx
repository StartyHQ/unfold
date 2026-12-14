import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { Globe, Megaphone, Plus, Upload, LayoutTemplate } from 'lucide-react';
import { useRef, useState } from 'react';
import { Reveal } from '@/components/reveal';
import { ProductSidebar } from '@/components/studio/product-sidebar';
import { ProjectCard, ProjectGrid } from '@/components/studio/project-cards';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { useFileUpload } from '@/hooks/use-file-upload';
import {
  brandImage,
  brandPlatforms,
  hexColour,
  type BrandPlatform,
} from '@/lib/brand-kit';
import {
  campaignsQuery,
  scanBrand,
  startManualCampaign,
  startProjectCampaign,
} from '@/lib/campaigns.functions';
import { deckSourcesQuery } from '@/lib/decks.functions';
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
  const [source, setSource] = useState<'site' | 'design' | 'upload'>('site');
  const [filter, setFilter] = useState('');
  const [site, setSite] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const [platforms, setPlatforms] = useState<BrandPlatform[]>([]);
  const [chat, setChat] = useState('');
  const [brand, setBrand] = useState('');
  const [colours, setColours] = useState(['']);
  const [file, setFile] = useState<File | null>(null);
  const form = useRef<HTMLFormElement>(null);
  const upload = useFileUpload();
  const client = useQueryClient();
  const navigate = useNavigate();
  const projects = useQuery(campaignsQuery(viewerId));
  const designs = useQuery({
    ...deckSourcesQuery(viewerId),
    enabled: source === 'design',
  });
  const choices = (designs.data ?? []).map(({ chat, title }) => ({
    value: chat,
    label: title,
  }));
  const matches = (projects.data ?? []).filter(({ title }) =>
    title.toLowerCase().includes(filter.trim().toLowerCase())
  );
  const start = useMutation({
    mutationFn: async () => {
      if (source === 'site') {
        if (!confirmed)
          throw new PublicError(
            'Confirm that you’re allowed to use the website’s content.'
          );
        const raw = site.trim();
        const url = /^[a-z][a-z\d+.-]*:/i.test(raw) ? raw : `https://${raw}`;
        if (!URL.canParse(url) || new URL(url).protocol !== 'https:')
          throw new PublicError('Enter a valid HTTPS website address.');
        return scanBrand({ data: { url, confirmed, platforms: [] } });
      }
      if (source === 'design') {
        if (!chat) throw new PublicError('Choose a finished design.');
        return startProjectCampaign({ data: { chat, platforms } });
      }
      if (!file || file.size > 1_250_000)
        throw new PublicError('Choose a logo image under 1.25 MB.');
      const selected = colours
        .filter((hex) => hex.trim())
        .map((value) => hexColour.safeParse(value.trim()));
      if (!selected.length || selected.some((item) => !item.success))
        throw new PublicError(
          'Add at least one six-digit hex colour, such as #243042.'
        );
      const uploaded = await upload.mutateAsync(file);
      return startManualCampaign({
        data: {
          name: brand,
          platforms,
          fileId: uploaded.fileId,
          colours: selected.flatMap((item) =>
            item.success
              ? [{ hex: item.data, name: item.data, job: 'unused' as const }]
              : []
          ),
        },
      });
    },
    onSuccess: ({ id }) => {
      void client.invalidateQueries({
        queryKey: campaignsQuery(viewerId).queryKey,
      });
      void navigate({
        to: '/studio/campaigns/$campaignId',
        params: { campaignId: id },
      });
    },
  });
  function focusNew() {
    setSource('site');
    requestAnimationFrame(() =>
      form.current?.querySelector<HTMLInputElement>('#campaign-site')?.focus()
    );
  }
  function choose(mode: typeof source) {
    start.reset();
    setSource(mode);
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
      <main className="sight-dash-main min-w-0 px-4 py-8 sm:px-8 sm:py-12">
        <div className="mx-auto w-full max-w-[72rem] space-y-10">
          <Reveal>
            <div className="mb-5">
              <h1 className="font-display text-3xl font-medium tracking-tight sm:text-4xl">
                Campaigns
              </h1>
              <p className="mt-2 max-w-[62ch] text-sm text-muted-foreground">
                Start with your website. Unfold will prepare a post prompt for
                your approval.
              </p>
            </div>
            <form
              ref={form}
              className="grid max-w-3xl gap-4 rounded-2xl border bg-card p-4 sm:p-6"
              onSubmit={(event) => {
                event.preventDefault();
                start.mutate();
              }}
            >
              <div
                className="flex flex-wrap items-center gap-2"
                role="group"
                aria-label="Brand kit source"
              >
                <Button
                  type="button"
                  size="sm"
                  variant={source === 'site' ? 'secondary' : 'ghost'}
                  aria-pressed={source === 'site'}
                  onClick={() => choose('site')}
                  disabled={start.isPending}
                >
                  <Globe /> Your website
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={source === 'design' ? 'secondary' : 'ghost'}
                  aria-pressed={source === 'design'}
                  onClick={() => choose('design')}
                  disabled={start.isPending}
                >
                  <LayoutTemplate /> Use an Unfold project
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={source === 'upload' ? 'secondary' : 'ghost'}
                  aria-pressed={source === 'upload'}
                  onClick={() => choose('upload')}
                  disabled={start.isPending}
                >
                  <Upload /> Upload logo + colours
                </Button>
              </div>
              {source === 'site' ? (
                <div className="grid gap-3">
                  <label
                    className="grid gap-1.5 text-sm font-medium"
                    htmlFor="campaign-site"
                  >
                    Website address
                    <Input
                      id="campaign-site"
                      required
                      inputMode="url"
                      autoComplete="url"
                      placeholder="yourbusiness.com"
                      maxLength={1950}
                      value={site}
                      onChange={(event) => {
                        setSite(event.target.value);
                        setConfirmed(false);
                      }}
                    />
                  </label>
                  <label className="flex items-start gap-2 text-sm text-muted-foreground">
                    <input
                      type="checkbox"
                      required
                      className="mt-1 size-4 shrink-0 accent-primary"
                      checked={confirmed}
                      onChange={(event) => setConfirmed(event.target.checked)}
                    />
                    This is my business’s website, or I’m allowed to use its
                    content.
                  </label>
                </div>
              ) : source === 'design' ? (
                <div className="grid gap-2 text-sm">
                  {designs.isPending ? (
                    <Skeleton className="h-9 w-full max-w-sm" />
                  ) : designs.isError ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <p role="alert">Couldn’t load your Unfold projects.</p>
                      <Button
                        size="sm"
                        variant="outline"
                        loading={designs.isFetching}
                        onClick={() => void designs.refetch()}
                      >
                        Try again
                      </Button>
                    </div>
                  ) : !choices.length ? (
                    <p className="text-muted-foreground">
                      No finished designs yet. Start with your website or a logo
                      instead.
                    </p>
                  ) : (
                    <Select
                      items={choices}
                      value={chat || null}
                      onValueChange={(value) => setChat(value ?? '')}
                    >
                      <SelectTrigger
                        className="w-full max-w-sm"
                        aria-label="Finished Unfold design"
                      >
                        <SelectValue placeholder="Choose a finished design" />
                      </SelectTrigger>
                      <SelectContent>
                        {choices.map(({ value, label }) => (
                          <SelectItem key={value} value={value}>
                            {label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                </div>
              ) : (
                <div className="grid gap-3">
                  <label
                    htmlFor="campaign-brand-name"
                    className="grid gap-1.5 text-sm font-medium"
                  >
                    Brand name
                    <Input
                      id="campaign-brand-name"
                      required
                      maxLength={120}
                      value={brand}
                      onChange={(event) => setBrand(event.target.value)}
                    />
                  </label>
                  <label
                    htmlFor="campaign-logo"
                    className="grid gap-1.5 text-sm font-medium"
                  >
                    Logo{' '}
                    <span className="text-xs font-normal text-muted-foreground">
                      PNG, JPEG, WebP, GIF or AVIF, up to 1.25 MB
                    </span>
                    <Input
                      id="campaign-logo"
                      required
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/gif,image/avif"
                      onChange={(event) =>
                        setFile(event.target.files?.[0] ?? null)
                      }
                    />
                  </label>
                  <div className="flex flex-wrap items-end gap-2">
                    {colours.map((hex, index) => (
                      <label
                        key={index}
                        htmlFor={`campaign-colour-${index}`}
                        className="grid w-25 gap-1.5 text-sm font-medium"
                      >
                        Colour {index + 1}
                        <Input
                          id={`campaign-colour-${index}`}
                          maxLength={7}
                          placeholder="Hex colour"
                          value={hex}
                          onChange={(event) =>
                            setColours((old) =>
                              old.map((value, i) =>
                                i === index ? event.target.value : value
                              )
                            )
                          }
                        />
                      </label>
                    ))}
                    {colours.length < 6 && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setColours((old) => [...old, ''])}
                      >
                        <Plus /> Add colour
                      </Button>
                    )}
                  </div>
                </div>
              )}
              {source !== 'site' && (
                <div className="grid gap-2">
                  <p className="text-xs font-medium text-muted-foreground">
                    Platforms for this campaign{' '}
                    <span className="font-normal">(optional)</span>
                  </p>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {brandPlatforms.map((platform) => (
                      <Button
                        key={platform}
                        type="button"
                        size="sm"
                        variant={
                          platforms.includes(platform) ? 'secondary' : 'outline'
                        }
                        aria-pressed={platforms.includes(platform)}
                        onClick={() =>
                          setPlatforms((old) =>
                            old.includes(platform)
                              ? old.filter((item) => item !== platform)
                              : [...old, platform]
                          )
                        }
                      >
                        {platform}
                      </Button>
                    ))}
                  </div>
                </div>
              )}
              {start.isError && (
                <p className="text-sm text-destructive" role="alert">
                  {errorMessage(start.error)}
                </p>
              )}
              <div className="flex flex-wrap items-center gap-3">
                <Button
                  type="submit"
                  size="lg"
                  loading={start.isPending}
                  disabled={source === 'design' && !chat}
                >
                  {source === 'site' ? 'Create campaign' : 'Create brand kit'}
                </Button>
                <span className="text-xs text-muted-foreground">
                  {source === 'site'
                    ? 'Scanning is free · 10 per day'
                    : 'Brand kits are free'}
                </span>
              </div>
            </form>
            <p className="mt-3 text-xs text-muted-foreground">
              Import from Instagram requires account connection.
            </p>
          </Reveal>
          <section aria-labelledby="your-campaigns">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <h2
                id="your-campaigns"
                className="font-heading text-xl font-medium tracking-tight"
              >
                Your campaigns
              </h2>
              <div className="flex items-center gap-3">
                {projects.data && (
                  <span className="text-xs text-muted-foreground">
                    {matches.length}{' '}
                    {matches.length === 1 ? 'campaign' : 'campaigns'}
                  </span>
                )}
                <Button variant="outline" size="sm" onClick={focusNew}>
                  <Plus /> New campaign
                </Button>
              </div>
            </div>
            {projects.isPending ? (
              <ProjectGrid>
                <Skeleton className="aspect-video" />
                <Skeleton className="aspect-video" />
              </ProjectGrid>
            ) : projects.isError ? (
              <div className="flex flex-wrap items-center gap-2 rounded-xl border bg-card p-4">
                <p role="alert" className="text-sm">
                  Couldn’t load campaigns.
                </p>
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
                      <div className="absolute inset-0 grid grid-rows-[1fr_auto] items-center bg-card px-4">
                        <div className="mx-auto grid min-h-0 max-w-[75%] place-items-center py-3">
                          {entry.logo ? (
                            <img
                              src={brandImage(entry.logo.id)}
                              width={entry.logo.width}
                              height={entry.logo.height}
                              alt=""
                              loading="lazy"
                              className="max-h-16 w-auto max-w-full object-contain sm:max-h-24"
                            />
                          ) : (
                            <span className="line-clamp-2 text-center font-display text-xl font-medium tracking-tight sm:text-2xl">
                              {entry.title}
                            </span>
                          )}
                        </div>
                        {entry.colours.length ? (
                          <svg
                            viewBox="0 0 120 12"
                            preserveAspectRatio="none"
                            aria-hidden="true"
                            className="mb-4 h-3 w-full overflow-hidden rounded-full border"
                          >
                            {entry.colours.map(({ hex }, i) => (
                              <rect
                                key={i}
                                x={(i * 120) / entry.colours.length}
                                y="0"
                                width={120 / entry.colours.length}
                                height="12"
                                fill={hex}
                              />
                            ))}
                          </svg>
                        ) : (
                          <span className="pb-4 text-center text-xs text-muted-foreground">
                            {entry.posts && entry.state === 'failed'
                              ? 'Campaign board'
                              : entry.state === 'failed'
                                ? 'Scan needs attention'
                                : entry.state && entry.state !== 'complete'
                                  ? 'Scanning website'
                                  : 'Brand kit'}
                          </span>
                        )}
                      </div>
                    }
                  />
                ))}
              </ProjectGrid>
            ) : (
              <p className="rounded-xl border bg-card px-5 py-7 text-sm text-muted-foreground">
                {filter.trim()
                  ? 'No campaigns match your search.'
                  : 'No campaigns yet. Start above to create your first campaign.'}
              </p>
            )}
          </section>
        </div>
      </main>
    </ProductSidebar>
  );
}
