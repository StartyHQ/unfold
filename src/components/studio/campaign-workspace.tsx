import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate } from '@tanstack/react-router';
import { cn } from 'cn';
import { ArrowLeft, Check, Circle, Plus, Trash2 } from 'lucide-react';
import { useEffect, useId, useState, type ReactNode } from 'react';
import { ModeToggle } from '@/components/mode-toggle';
import { PendingIcon } from '@/components/page-pending';
import { PrivacyChoices } from '@/components/privacy-choices';
import { AccountButton } from '@/components/studio/account-button';
import { CampaignPostBoardPanel } from '@/components/studio/campaign-post-board';
import {
  ConversationComposer,
  ConversationHeader,
  ConversationInput,
  ConversationLog,
  ConversationPanel,
  ConversationSend,
  ConversationToggle,
} from '@/components/studio/conversation-panel';
import { CreditGuide } from '@/components/studio/credit-guide';
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Button, buttonVariants } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { toast } from '@/components/ui/toast';
import { useFileUpload } from '@/hooks/use-file-upload';
import {
  brandContrast,
  brandImage,
  brandKitSchema,
  colourJobs,
  hexColour,
  missingBrandFields,
  scanning,
  type BrandAsset,
  type BrandKit,
} from '@/lib/brand-kit';
import {
  askForBrandEdit,
  campaignQuery,
  campaignsQuery,
  removeCampaign,
  retryCampaignScan,
  updateBrandKit,
  uploadBrandImage,
  type readCampaign,
} from '@/lib/campaigns.functions';
import { PublicError, errorMessage } from '@/lib/public-error';

type Row = NonNullable<Awaited<ReturnType<typeof readCampaign>>>;
const description =
  'Review what came from your source. Add what’s missing or change anything before using the kit.';
const stages = [
  ['reading', 'Check access and read website pages'],
  ['assets', 'Look for logos, colours, fonts and photos'],
  ['organizing', 'Review what’s supported by the source'],
  ['complete', 'Save the brand kit'],
] as const;
const fileTypes = 'image/png,image/jpeg,image/webp,image/gif,image/avif';

export function CampaignWorkspace({
  row,
  viewerId,
  refreshFailed,
  retryRefresh,
}: {
  row: Row;
  viewerId: string;
  refreshFailed: boolean;
  retryRefresh: () => void;
}) {
  const [draft, setDraft] = useState(row.kit);
  const [prompt, setPrompt] = useState('');
  const [attested, setAttested] = useState(false);
  const [showBrand, setShowBrand] = useState(false);
  const [chatOpen, setChatOpen] = useState(true);
  const chatId = useId();
  const hasChat = !row.postBoard || showBrand;
  useEffect(() => {
    if (!hasChat) return;
    const toggle = (event: KeyboardEvent) => {
      if (
        event.key.toLowerCase() !== 'h' ||
        event.ctrlKey ||
        event.metaKey ||
        event.altKey ||
        event.repeat ||
        (event.target instanceof HTMLElement &&
          event.target.closest(
            'input,textarea,[contenteditable],[role="dialog"]'
          ))
      )
        return;
      event.preventDefault();
      setChatOpen((open) => !open);
    };
    window.addEventListener('keydown', toggle);
    return () => window.removeEventListener('keydown', toggle);
  }, [hasChat]);
  const client = useQueryClient();
  const navigate = useNavigate();
  const running = scanning(row.scan);
  const dirty = JSON.stringify(draft) !== JSON.stringify(row.kit);
  const refresh = () =>
    Promise.all([
      client.invalidateQueries({
        queryKey: campaignQuery(viewerId, row.id).queryKey,
      }),
      client.invalidateQueries({ queryKey: campaignsQuery(viewerId).queryKey }),
    ]);
  const save = useMutation({
    mutationFn: async () => {
      const parsed = brandKitSchema.safeParse(draft);
      if (!parsed.success)
        throw new PublicError(
          parsed.error.issues[0]?.message ??
            'Check the fields in the brand kit.'
        );
      const prior = new Set(missingBrandFields(row.kit));
      const remaining = new Set(missingBrandFields(parsed.data));
      const missing = [
        ...new Set([
          ...parsed.data.missing.filter(
            (item) => !prior.has(item) || remaining.has(item)
          ),
          ...[...remaining].filter((item) => !prior.has(item)),
        ]),
      ].slice(0, 24);
      return updateBrandKit({
        data: {
          id: row.id,
          revision: row.revision,
          kit: { ...parsed.data, missing },
        },
      });
    },
    onSuccess: async () => {
      toast.add({ title: 'Brand kit saved', type: 'success' });
      await refresh();
    },
  });
  const chat = useMutation({
    mutationFn: () =>
      askForBrandEdit({ data: { id: row.id, revision: row.revision, prompt } }),
    onSuccess: async () => {
      setPrompt('');
      await refresh();
    },
  });
  const again = useMutation({
    mutationFn: () =>
      retryCampaignScan({ data: { id: row.id, confirmed: attested } }),
    onSuccess: async () => {
      setAttested(false);
      await refresh();
    },
  });
  const remove = useMutation({
    mutationFn: () => removeCampaign({ data: row.id }),
    onSuccess: async () => {
      void client.invalidateQueries({
        queryKey: campaignsQuery(viewerId).queryKey,
      });
      await navigate({ to: '/studio/campaigns' });
      toast.add({ title: 'Campaign deleted', type: 'success' });
    },
  });
  const upload = useFileUpload();
  const image = useMutation({
    mutationFn: async ({
      file,
    }: {
      file: File;
      slot: 'light' | 'dark' | 'photo';
    }) => {
      if (file.size > 1_250_000)
        throw new PublicError('Choose an image under 1.25 MB.');
      const saved = await upload.mutateAsync(file);
      return uploadBrandImage({ data: { id: row.id, fileId: saved.fileId } });
    },
    onSuccess: (asset, { slot }) => {
      setDraft((kit) =>
        slot === 'photo'
          ? {
              ...kit,
              photos: [...kit.photos, { ...asset, caption: '', use: true }],
            }
          : { ...kit, logo: { ...kit.logo, source: 'upload', [slot]: asset } }
      );
    },
  });
  const locked =
    running ||
    save.isPending ||
    chat.isPending ||
    image.isPending ||
    again.isPending ||
    remove.isPending;
  function edit<K extends keyof BrandKit>(key: K, value: BrandKit[K]) {
    setDraft((old) => ({ ...old, [key]: value }));
  }
  function fileInput(slot: 'light' | 'dark' | 'photo', label: string) {
    return (
      <label className="grid gap-1.5 text-xs font-medium">
        {label}
        <Input
          type="file"
          accept={fileTypes}
          aria-label={label}
          disabled={locked}
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) image.mutate({ file, slot });
            event.target.value = '';
          }}
        />
      </label>
    );
  }
  const stage = row.scan
    ? stages.findIndex(([state]) => state === row.scan?.state)
    : -1;
  const contrast = draft.colours.some(
    (a) =>
      a.job === 'background' &&
      hexColour.safeParse(a.hex).success &&
      draft.colours.some(
        (b) =>
          b.job === 'text' &&
          hexColour.safeParse(b.hex).success &&
          brandContrast(a.hex, b.hex) < 4.5
      )
  );
  const header = (
    <header className="grid shrink-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-2 border-b bg-card px-2 py-2 sm:px-4 md:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]">
      <div className="flex min-w-0 items-center gap-2">
        <Link
          to="/studio/campaigns"
          className={cn(
            buttonVariants({ size: 'icon-sm', variant: 'ghost' }),
            'shrink-0'
          )}
          aria-label="Back to Campaigns"
          title="Back to Campaigns"
        >
          <PendingIcon to="/studio/campaigns">
            <ArrowLeft />
          </PendingIcon>
        </Link>
        {hasChat && (
          <ConversationToggle
            open={chatOpen}
            controls={chatId}
            shortcut="H"
            onClick={() => setChatOpen(!chatOpen)}
          />
        )}
        <h1 className="truncate text-sm font-medium">{row.kit.name}</h1>
      </div>
      {row.postBoard ? (
        <div
          role="group"
          aria-label="Campaign view"
          className="order-last col-span-2 flex flex-wrap items-center justify-center gap-2 md:order-none md:col-span-1"
        >
          <Button
            size="sm"
            variant={showBrand ? 'ghost' : 'secondary'}
            aria-pressed={!showBrand}
            onClick={() => setShowBrand(false)}
          >
            Posts
          </Button>
          <Button
            size="sm"
            variant={showBrand ? 'secondary' : 'ghost'}
            aria-pressed={showBrand}
            onClick={() => setShowBrand(true)}
          >
            Brand kit
          </Button>
        </div>
      ) : (
        <ol
          aria-label="Campaign steps"
          className="order-last col-span-2 flex flex-wrap items-center justify-center gap-2 text-xs sm:gap-3 md:order-none md:col-span-1"
        >
          {['Brand', 'Plan', 'Posts', 'Publish'].map((step, i) => (
            <li
              key={step}
              aria-current={i === 0 ? 'step' : undefined}
              className={cn(
                'rounded-md px-2 py-1',
                i === 0
                  ? 'bg-unfold-highlight-soft font-medium text-foreground'
                  : 'text-muted-foreground'
              )}
            >
              {i + 1} {step}
            </li>
          ))}
        </ol>
      )}
      <div className="flex items-center justify-end gap-1">
        <CreditGuide />
        <ModeToggle />
        <div className="sight-avatar-only">
          <AccountButton
            settingsTo="/settings"
            signInTo="/sign-in"
            accounts={<Link to="/settings" hash="connected-accounts" />}
          />
        </div>
      </div>
    </header>
  );
  if (row.postBoard && !showBrand)
    return (
      <main className="flex min-h-dvh min-w-0 flex-col md:h-dvh md:min-h-0">
        {header}
        <CampaignPostBoardPanel
          board={row.postBoard}
          scan={row.scan}
          id={row.id}
          viewerId={viewerId}
          refreshFailed={refreshFailed}
          retryRefresh={retryRefresh}
        />
      </main>
    );
  return (
    <main className="flex min-h-dvh min-w-0 flex-col md:h-dvh md:min-h-0">
      {header}
      <div
        className={cn('grid min-h-0 flex-1 items-stretch', {
          'md:grid-cols-[minmax(250px,27%)_minmax(0,1fr)]': chatOpen,
        })}
      >
        <ConversationPanel
          id={chatId}
          className={cn(
            'flex flex-col border-b bg-card md:border-r md:border-b-0',
            { hidden: !chatOpen }
          )}
        >
          <ConversationHeader className="border-b px-4 py-3">
            <h2 className="text-sm font-medium">Conversation</h2>
            <span className="text-xs text-muted-foreground">Brand</span>
          </ConversationHeader>
          <ConversationLog className="max-h-80 flex-1 space-y-5 px-4 py-4 md:max-h-none">
            {row.scan ? (
              <div className="space-y-3">
                <p className="rounded-xl bg-muted px-3 py-2 text-sm break-all">
                  {row.kit.site}
                </p>
                <div className="rounded-xl border px-3 py-3 text-sm">
                  <p className="font-medium">
                    {row.scan.state === 'complete'
                      ? 'Scan complete'
                      : row.scan.state === 'failed'
                        ? 'Scan stopped'
                        : 'Scanning your brand'}{' '}
                    <span className="font-normal text-muted-foreground">
                      · Free
                    </span>
                  </p>
                  <ul className="mt-2 grid gap-1.5">
                    {stages.map(([key, label], i) => {
                      const done = stage > i || row.scan?.state === 'complete';
                      return (
                        <li
                          key={key}
                          className="flex items-start gap-2 text-xs text-muted-foreground"
                        >
                          {done ? (
                            <Check
                              className="mt-0.5 size-3 shrink-0 text-foreground"
                              aria-hidden="true"
                            />
                          ) : (
                            <Circle
                              className="mt-0.5 size-3 shrink-0"
                              aria-hidden="true"
                            />
                          )}
                          <span
                            className={cn(
                              stage === i && running
                                ? 'font-medium text-foreground'
                                : ''
                            )}
                          >
                            {label}
                            {stage === i && running ? '…' : ''}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                  {row.scan.pages.length > 0 && (
                    <details className="mt-2 text-xs">
                      <summary className="cursor-pointer text-muted-foreground">
                        {row.scan.pages.length}{' '}
                        {row.scan.pages.length === 1 ? 'page' : 'pages'} read
                      </summary>
                      <ul className="mt-2 space-y-1">
                        {row.scan.pages.map((page) => (
                          <li key={page}>
                            <a
                              href={page}
                              target="_blank"
                              rel="noreferrer"
                              className="break-all underline"
                            >
                              {page}
                            </a>
                          </li>
                        ))}
                      </ul>
                    </details>
                  )}
                  {row.scan.state === 'complete' && (
                    <p className="mt-2 text-xs text-muted-foreground">
                      {row.kit.colours.length} colours, {row.kit.photos.length}{' '}
                      photos and {row.kit.reviews.length} sourced reviews.
                    </p>
                  )}
                </div>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">
                {row.kit.logo.source === 'project'
                  ? 'Started from an Unfold design. Check the colours and fonts, then fill in the business details.'
                  : 'Started from your uploaded logo and colours. Add the details you want this brand kit to carry.'}
              </p>
            )}
            {row.scan?.state === 'failed' && (
              <div className="space-y-2 text-sm">
                <p className="text-destructive" role="alert">
                  {row.scan.error}
                </p>
                {row.revision === 0 &&
                  (!row.postBoard || row.postBoard.status === 'unapproved') && (
                    <label className="flex items-start gap-2 text-xs">
                      <input
                        type="checkbox"
                        className="mt-0.5 accent-primary"
                        checked={attested}
                        onChange={(event) => setAttested(event.target.checked)}
                      />
                      I’m allowed to use this website’s content.
                    </label>
                  )}
                {row.revision === 0 &&
                  (!row.postBoard || row.postBoard.status === 'unapproved') && (
                    <Button
                      variant="outline"
                      size="sm"
                      loading={again.isPending}
                      disabled={!attested || dirty}
                      onClick={() => again.mutate()}
                    >
                      Retry scan
                    </Button>
                  )}
                {again.isError && (
                  <p className="text-destructive" role="alert">
                    {errorMessage(again.error)}
                  </p>
                )}
              </div>
            )}
            {refreshFailed && (
              <div className="grid justify-items-start gap-2 text-sm">
                <p role="alert">Couldn’t refresh this campaign.</p>
                <Button variant="outline" size="sm" onClick={retryRefresh}>
                  Try again
                </Button>
              </div>
            )}
            {!running && row.kit.missing.length > 0 && (
              <div className="space-y-2 text-sm">
                <p className="font-medium">Still missing</p>
                <p className="leading-relaxed text-muted-foreground">
                  {row.kit.missing.join(', ')}.
                </p>
              </div>
            )}
            {row.messages.map((message, i) => (
              <p
                key={i}
                className={cn(
                  'rounded-xl px-3 py-2 text-sm wrap-break-word whitespace-pre-wrap',
                  message.role === 'user' ? 'ml-6 bg-muted' : 'border'
                )}
              >
                {message.text}
              </p>
            ))}
            {chat.isPending && (
              <p role="status" className="text-sm text-muted-foreground">
                Reading your edit…
              </p>
            )}
          </ConversationLog>
          {!running && (
            <ConversationComposer
              className="grid shrink-0 gap-2 border-t p-3"
              onSubmit={(event) => {
                event.preventDefault();
                if (!locked && !dirty && prompt.trim()) chat.mutate();
              }}
            >
              <div className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-2 rounded-xl border bg-background p-1">
                <ConversationInput
                  compact
                  value={prompt}
                  onChange={(event) => setPrompt(event.target.value)}
                  maxLength={1200}
                  aria-label="Change the brand kit"
                  placeholder="Change the brand kit…"
                  disabled={locked || dirty}
                  onKeyDown={(event) => {
                    if (
                      event.key === 'Enter' &&
                      !event.shiftKey &&
                      !event.nativeEvent.isComposing
                    ) {
                      event.preventDefault();
                      event.currentTarget.form?.requestSubmit();
                    }
                  }}
                />
                <ConversationSend
                  loading={chat.isPending}
                  disabled={locked || dirty || !prompt.trim()}
                />
              </div>
              {chat.isError && (
                <p className="text-xs text-destructive" role="alert">
                  {errorMessage(chat.error)}
                </p>
              )}
              <p className="px-1 text-xs text-muted-foreground">
                {dirty
                  ? 'Save or discard direct edits before using chat.'
                  : 'AI can make mistakes. Review edits before using them.'}
              </p>
            </ConversationComposer>
          )}
        </ConversationPanel>
        <section
          aria-labelledby="brand-kit-heading"
          className="min-w-0 md:overflow-y-auto"
        >
          <div className="mx-auto grid max-w-6xl gap-5 p-4 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <h2
                  id="brand-kit-heading"
                  className="font-heading text-2xl font-medium tracking-tight"
                >
                  Brand kit
                </h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  {running
                    ? 'The kit will open here as soon as the scan is saved.'
                    : description}
                </p>
              </div>
              {!running && (
                <div className="flex flex-wrap items-center gap-2">
                  {dirty && (
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={locked}
                      onClick={() => {
                        setDraft(row.kit);
                        save.reset();
                      }}
                    >
                      Discard changes
                    </Button>
                  )}
                  <Button
                    type="submit"
                    form="brand-kit-editor"
                    size="sm"
                    disabled={!dirty || locked}
                    loading={save.isPending}
                  >
                    Save brand kit
                  </Button>
                </div>
              )}
            </div>
            {save.isError && (
              <p className="text-sm text-destructive" role="alert">
                {errorMessage(save.error)}
              </p>
            )}
            {image.isError && (
              <p className="text-sm text-destructive" role="alert">
                {errorMessage(image.error)}
              </p>
            )}
            {image.isPending && (
              <p className="text-sm text-muted-foreground" role="status">
                Uploading image…
              </p>
            )}
            {running ? (
              <div
                aria-busy="true"
                className="grid items-stretch gap-3 sm:grid-cols-2 lg:grid-cols-3"
              >
                <Skeleton className="h-52" />
                <Skeleton className="h-52" />
                <Skeleton className="h-52" />
              </div>
            ) : (
              <form
                id="brand-kit-editor"
                onSubmit={(event) => {
                  event.preventDefault();
                  if (!locked && dirty) save.mutate();
                }}
                className="grid gap-4"
              >
                <fieldset disabled={locked} className="grid min-w-0 gap-4">
                  <div className="grid items-stretch gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
                    <KitSection title="Brand details">
                      <Line
                        label="Brand name"
                        value={draft.name}
                        onChange={(v) => edit('name', v)}
                        max={120}
                      />
                      <Line
                        label="Website"
                        value={draft.site}
                        onChange={(v) => edit('site', v)}
                        max={2000}
                      />
                      <Line
                        label="Visual style"
                        value={draft.style}
                        onChange={(v) => edit('style', v)}
                        multiline
                      />
                    </KitSection>
                    <KitSection title="Fonts">
                      <Line
                        label="Heading font"
                        value={draft.fonts.heading}
                        onChange={(v) =>
                          edit('fonts', { ...draft.fonts, heading: v })
                        }
                      />
                      <Line
                        label="Body font"
                        value={draft.fonts.body}
                        onChange={(v) =>
                          edit('fonts', { ...draft.fonts, body: v })
                        }
                      />
                      <Line
                        label="Free match or font note"
                        value={draft.fonts.note}
                        onChange={(v) =>
                          edit('fonts', { ...draft.fonts, note: v })
                        }
                        multiline
                      />
                    </KitSection>
                  </div>
                  <div className="grid items-stretch gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
                    <KitSection
                      title="Logo"
                      aside={
                        !draft.logo.dark && draft.logo.light
                          ? 'One version'
                          : undefined
                      }
                    >
                      <div className="grid items-start gap-2 sm:grid-cols-2">
                        {(['light', 'dark'] as const).map((slot) => (
                          <div className="grid min-w-0 gap-2" key={slot}>
                            <div
                              className={cn(
                                'grid min-h-20 place-items-center rounded-lg border p-3',
                                slot === 'dark'
                                  ? 'bg-brand-night text-brand-paper'
                                  : 'bg-brand-paper text-brand-night'
                              )}
                            >
                              {draft.logo[slot] ? (
                                <BrandImage
                                  asset={draft.logo[slot]}
                                  fallback={`${slot === 'light' ? 'Light' : 'Dark'} logo`}
                                  className="max-h-12 w-auto max-w-full object-contain"
                                />
                              ) : (
                                <span className="text-center text-xs">
                                  No {slot} logo
                                </span>
                              )}
                            </div>
                            {fileInput(
                              slot,
                              slot === 'light' ? 'Light logo' : 'Dark logo'
                            )}
                            {draft.logo[slot] && (
                              <Line
                                label="Logo alt text"
                                value={draft.logo[slot].alt}
                                onChange={(value) => {
                                  const chosen = draft.logo[slot];
                                  if (chosen)
                                    edit('logo', {
                                      ...draft.logo,
                                      [slot]: { ...chosen, alt: value },
                                    });
                                }}
                              />
                            )}
                            {draft.logo[slot] && (
                              <Button
                                size="sm"
                                variant="ghost"
                                className="justify-self-start"
                                onClick={() =>
                                  edit('logo', { ...draft.logo, [slot]: null })
                                }
                              >
                                Remove {slot} logo
                              </Button>
                            )}
                          </div>
                        ))}
                      </div>
                    </KitSection>
                    <KitSection title="Colours" aside="Set each colour’s job">
                      {!draft.colours.length && (
                        <p className="text-sm text-muted-foreground">
                          No colours found.
                        </p>
                      )}
                      {draft.colours.map((colour, i) => {
                        const replace = (value: typeof colour) =>
                          edit(
                            'colours',
                            draft.colours.map((item, index) =>
                              index === i ? value : item
                            )
                          );
                        return (
                          <div
                            key={i}
                            className="grid grid-cols-[auto_minmax(0,1fr)_minmax(0,1fr)_auto] items-center gap-2"
                          >
                            <svg
                              viewBox="0 0 20 20"
                              className="size-6 rounded-md border"
                              aria-hidden="true"
                            >
                              <rect
                                width="20"
                                height="20"
                                fill={
                                  hexColour.safeParse(colour.hex).success
                                    ? colour.hex
                                    : 'currentColor'
                                }
                              />
                            </svg>
                            <Input
                              aria-label={`Colour ${i + 1} name`}
                              value={colour.name}
                              maxLength={80}
                              onChange={(event) =>
                                replace({ ...colour, name: event.target.value })
                              }
                            />
                            <Input
                              aria-label={`Colour ${i + 1} hex`}
                              value={colour.hex}
                              maxLength={7}
                              onChange={(event) =>
                                replace({ ...colour, hex: event.target.value })
                              }
                            />
                            <Button
                              variant="ghost"
                              size="icon-sm"
                              aria-label={`Remove colour ${i + 1}`}
                              onClick={() =>
                                edit(
                                  'colours',
                                  draft.colours.filter(
                                    (_, index) => index !== i
                                  )
                                )
                              }
                            >
                              <Trash2 />
                            </Button>
                            <div className="col-span-4 pl-8">
                              <Select
                                items={colourJobs}
                                value={colour.job}
                                onValueChange={(value) => {
                                  if (value) replace({ ...colour, job: value });
                                }}
                              >
                                <SelectTrigger
                                  size="sm"
                                  aria-label={`Job for colour ${i + 1}`}
                                >
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                  {colourJobs.map(({ value, label }) => (
                                    <SelectItem key={value} value={value}>
                                      {label}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            </div>
                          </div>
                        );
                      })}
                      {contrast && (
                        <p className="text-xs text-destructive">
                          At least one text and background pair is below 4.5:1
                          contrast. Give those colours different jobs or adjust
                          their shades.
                        </p>
                      )}
                      {draft.colours.length < 12 && (
                        <Button
                          variant="outline"
                          size="sm"
                          className="justify-self-start"
                          onClick={() =>
                            edit('colours', [
                              ...draft.colours,
                              { hex: '', name: '', job: 'unused' },
                            ])
                          }
                        >
                          <Plus /> Add colour
                        </Button>
                      )}
                    </KitSection>
                  </div>
                  <KitSection
                    title="Photos"
                    aside={`${draft.photos.filter((photo) => photo.use).length} of ${draft.photos.length} selected`}
                  >
                    {!draft.photos.length && (
                      <p className="text-sm text-muted-foreground">
                        No photos in this kit. You can add your own.
                      </p>
                    )}
                    {draft.photos.length > 0 && (
                      <div className="grid grid-cols-2 items-stretch gap-3 sm:grid-cols-3 xl:grid-cols-4">
                        {draft.photos.map((photo, i) => {
                          const replace = (value: typeof photo) =>
                            edit(
                              'photos',
                              draft.photos.map((item, index) =>
                                index === i ? value : item
                              )
                            );
                          return (
                            <div
                              key={photo.id}
                              className="grid min-w-0 content-start gap-2 rounded-lg border p-2"
                            >
                              <BrandImage
                                asset={photo}
                                fallback={`Brand photo ${i + 1}`}
                                className="aspect-video w-full rounded-md object-cover"
                              />
                              <label className="flex items-center gap-2 text-xs">
                                <input
                                  type="checkbox"
                                  className="accent-primary"
                                  checked={photo.use}
                                  onChange={(event) =>
                                    replace({
                                      ...photo,
                                      use: event.target.checked,
                                    })
                                  }
                                />{' '}
                                Use photo {i + 1}
                              </label>
                              <Line
                                label="Alt text"
                                value={photo.alt}
                                onChange={(v) => replace({ ...photo, alt: v })}
                              />
                              <Line
                                label="Caption"
                                value={photo.caption}
                                onChange={(v) =>
                                  replace({ ...photo, caption: v })
                                }
                              />
                              <Button
                                variant="ghost"
                                size="sm"
                                className="justify-self-start"
                                onClick={() =>
                                  edit(
                                    'photos',
                                    draft.photos.filter(
                                      (_, index) => index !== i
                                    )
                                  )
                                }
                              >
                                Remove photo
                              </Button>
                            </div>
                          );
                        })}
                      </div>
                    )}
                    {draft.photos.length < 12 && (
                      <div className="max-w-xs">
                        {fileInput('photo', 'Add a photo')}
                      </div>
                    )}
                  </KitSection>
                  <div className="grid items-stretch gap-4 lg:grid-cols-3">
                    <KitSection title="How you sound">
                      <Lines
                        label="Voice traits"
                        value={draft.voice.traits}
                        onChange={(v) =>
                          edit('voice', { ...draft.voice, traits: v })
                        }
                      />
                      <Lines
                        label="Say"
                        value={draft.voice.say}
                        onChange={(v) =>
                          edit('voice', { ...draft.voice, say: v })
                        }
                      />
                      <Lines
                        label="Avoid"
                        value={draft.voice.avoid}
                        onChange={(v) =>
                          edit('voice', { ...draft.voice, avoid: v })
                        }
                      />
                    </KitSection>
                    <KitSection title="What you sell">
                      <Line
                        label="Business"
                        value={draft.business.what}
                        onChange={(v) =>
                          edit('business', { ...draft.business, what: v })
                        }
                        multiline
                      />
                      <Lines
                        label="Products or services"
                        value={draft.business.offers}
                        onChange={(v) =>
                          edit('business', { ...draft.business, offers: v })
                        }
                        max={16}
                      />
                      <Line
                        label="Audience"
                        value={draft.business.audience}
                        onChange={(v) =>
                          edit('business', { ...draft.business, audience: v })
                        }
                      />
                      <Lines
                        label="Locations"
                        value={draft.business.places}
                        onChange={(v) =>
                          edit('business', { ...draft.business, places: v })
                        }
                        max={16}
                      />
                    </KitSection>
                    <KitSection title="Links and facts">
                      <Line
                        label="Booking link"
                        value={draft.facts.bookingUrl}
                        onChange={(v) =>
                          edit('facts', { ...draft.facts, bookingUrl: v })
                        }
                        max={2000}
                      />
                      <Line
                        label="Prices"
                        value={draft.facts.prices}
                        onChange={(v) =>
                          edit('facts', { ...draft.facts, prices: v })
                        }
                      />
                      <Line
                        label="Current offer"
                        value={draft.facts.offer}
                        onChange={(v) =>
                          edit('facts', { ...draft.facts, offer: v })
                        }
                        multiline
                      />
                      {draft.facts.socials.map((item, i) => {
                        const change = (value: typeof item) =>
                          edit('facts', {
                            ...draft.facts,
                            socials: draft.facts.socials.map((old, index) =>
                              index === i ? value : old
                            ),
                          });
                        return (
                          <div key={i} className="grid gap-2 border-t pt-2">
                            <Line
                              label="Platform"
                              value={item.platform}
                              onChange={(v) => change({ ...item, platform: v })}
                            />
                            <Line
                              label="Profile link"
                              value={item.url}
                              onChange={(v) => change({ ...item, url: v })}
                              max={2000}
                            />
                            <Button
                              size="sm"
                              variant="ghost"
                              className="justify-self-start"
                              onClick={() =>
                                edit('facts', {
                                  ...draft.facts,
                                  socials: draft.facts.socials.filter(
                                    (_, index) => index !== i
                                  ),
                                })
                              }
                            >
                              Remove link
                            </Button>
                          </div>
                        );
                      })}
                      {draft.facts.socials.length < 12 && (
                        <Button
                          size="sm"
                          variant="outline"
                          className="justify-self-start"
                          onClick={() =>
                            edit('facts', {
                              ...draft.facts,
                              socials: [
                                ...draft.facts.socials,
                                { platform: '', url: '' },
                              ],
                            })
                          }
                        >
                          Add social link
                        </Button>
                      )}
                    </KitSection>
                  </div>
                  <KitSection
                    title="Reviews"
                    aside="Keep quotes verbatim with their source"
                  >
                    {!draft.reviews.length && (
                      <p className="text-sm text-muted-foreground">
                        No sourced reviews in this kit.
                      </p>
                    )}
                    {draft.reviews.map((review, i) => {
                      const change = (value: typeof review) =>
                        edit(
                          'reviews',
                          draft.reviews.map((old, index) =>
                            index === i ? value : old
                          )
                        );
                      return (
                        <div key={i} className="grid gap-2 border-t pt-3">
                          <Line
                            label="Review quote"
                            value={review.text}
                            onChange={(v) => change({ ...review, text: v })}
                            max={2000}
                            multiline
                          />
                          <div className="grid items-start gap-2 sm:grid-cols-2">
                            <Line
                              label="Author"
                              value={review.author}
                              onChange={(v) => change({ ...review, author: v })}
                            />
                            <Line
                              label="Source page"
                              value={review.source}
                              onChange={(v) => change({ ...review, source: v })}
                              max={2000}
                            />
                          </div>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="justify-self-start"
                            onClick={() =>
                              edit(
                                'reviews',
                                draft.reviews.filter((_, index) => index !== i)
                              )
                            }
                          >
                            Remove review
                          </Button>
                        </div>
                      );
                    })}
                    {draft.reviews.length < 30 && (
                      <Button
                        size="sm"
                        variant="outline"
                        className="justify-self-start"
                        onClick={() =>
                          edit('reviews', [
                            ...draft.reviews,
                            { text: '', author: '', source: '' },
                          ])
                        }
                      >
                        Add review
                      </Button>
                    )}
                  </KitSection>
                  <KitSection title="Missing details">
                    <Lines
                      label="One item per line"
                      value={draft.missing}
                      onChange={(v) => edit('missing', v)}
                      max={24}
                    />
                  </KitSection>
                </fieldset>
              </form>
            )}
            {!running && (
              <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-4">
                <span className="text-xs text-muted-foreground">
                  {row.platforms.length
                    ? row.platforms.join(', ')
                    : 'No platforms selected'}
                </span>
                <PrivacyChoices className="text-xs text-muted-foreground hover:underline" />
                <AlertDialog>
                  <AlertDialogTrigger
                    render={
                      <Button size="sm" variant="ghost" disabled={locked} />
                    }
                  >
                    Delete campaign
                  </AlertDialogTrigger>
                  <AlertDialogContent>
                    <AlertDialogHeader>
                      <AlertDialogTitle>Delete this campaign?</AlertDialogTitle>
                      <AlertDialogDescription>
                        The campaign will be removed from your library. Its
                        saved brand kit stays in your account.
                      </AlertDialogDescription>
                    </AlertDialogHeader>
                    {remove.isError && (
                      <p role="alert" className="text-sm text-destructive">
                        {errorMessage(remove.error)}
                      </p>
                    )}
                    <AlertDialogFooter>
                      <AlertDialogCancel disabled={remove.isPending}>
                        Cancel
                      </AlertDialogCancel>
                      <Button
                        variant="destructive"
                        loading={remove.isPending}
                        onClick={() => remove.mutate()}
                      >
                        Delete campaign
                      </Button>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
              </div>
            )}
          </div>
        </section>
      </div>
    </main>
  );
}

function KitSection({
  title,
  aside,
  children,
}: {
  title: string;
  aside?: string;
  children: ReactNode;
}) {
  return (
    <section className="grid min-w-0 content-start gap-3 rounded-xl border bg-card p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="font-medium">{title}</h3>
        {aside && (
          <span className="text-xs text-muted-foreground">{aside}</span>
        )}
      </div>
      {children}
    </section>
  );
}
function Line({
  label,
  value,
  onChange,
  max = 1000,
  multiline,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  max?: number;
  multiline?: boolean;
}) {
  const props = {
    value,
    maxLength: max,
    onChange: (event: { target: { value: string } }) =>
      onChange(event.target.value),
  };
  return (
    <label className="grid min-w-0 gap-1.5 text-xs font-medium">
      {label}
      {multiline ? <Textarea rows={2} {...props} /> : <Input {...props} />}
    </label>
  );
}
function Lines({
  label,
  value,
  onChange,
  max = 12,
}: {
  label: string;
  value: string[];
  onChange: (value: string[]) => void;
  max?: number;
}) {
  return (
    <Line
      label={label}
      value={value.join('\n')}
      max={max * 1000}
      onChange={(text) =>
        onChange(
          text
            .split('\n')
            .slice(0, max)
            .map((item) => item.slice(0, 1000))
        )
      }
      multiline
    />
  );
}
function BrandImage({
  asset,
  fallback,
  className,
}: {
  asset: BrandAsset;
  fallback: string;
  className: string;
}) {
  return (
    <img
      src={brandImage(asset.id)}
      alt={asset.alt || fallback}
      width={asset.width}
      height={asset.height}
      loading="lazy"
      className={className}
    />
  );
}
