import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate } from '@tanstack/react-router';
import { ArrowLeft, Check, Pencil, Plus, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useId, useState } from 'react';
import { cn } from 'cn';
import { PrivacyChoices } from '@/components/privacy-choices';
import { Reveal } from '@/components/reveal';
import { PendingIcon } from '@/components/page-pending';
import { Button, buttonVariants } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Spinner } from '@/components/ui/spinner';
import { Textarea } from '@/components/ui/textarea';
import { useFileUpload } from '@/hooks/use-file-upload';
import {
  kitInput,
  platforms,
  type IdeaKit,
  type Platform,
} from '@/lib/campaign-ideas';
import {
  ideaCampaignQuery,
  removeIdeaCampaign,
  sendIdeaAction,
  updateIdeaKit,
  type IdeaCampaign,
} from '@/lib/campaign-ideas.functions';
import { designAccessQuery } from '@/lib/design-plans.functions';
import { errorMessage } from '@/lib/public-error';
import { campaignsQuery } from '@/lib/campaigns.functions';
import { AccountButton } from './account-button';
import { CampaignIdeaCard, CampaignMediaWatcher } from './campaign-idea-card';
import {
  ConversationComposer,
  ConversationDisclaimer,
  ConversationHeader,
  ConversationLog,
  ConversationPanel,
  ConversationSend,
  ConversationToggle,
} from './conversation-panel';
import { CreditGuide } from './credit-guide';

type Action = Parameters<typeof sendIdeaAction>[0]['data']['action'];

function KitEditor({
  id,
  kit,
  busy,
  refresh,
}: {
  id: string;
  kit: IdeaKit;
  busy: boolean;
  refresh: () => Promise<void>;
}) {
  const fieldId = useId();
  const [name, setName] = useState(kit.name);
  const [colors, setColors] = useState(kit.colors.join(', '));
  const [fonts, setFonts] = useState(kit.fonts);
  const [style, setStyle] = useState(kit.style);
  const [file, setFile] = useState<File>();
  const [remove, setRemove] = useState(false);
  const [message, setMessage] = useState('');
  const upload = useFileUpload();
  const save = useMutation({
    mutationFn: async () => {
      const next = kitInput.safeParse({
        name,
        colors: colors.split(/[\s,]+/).filter(Boolean),
        fonts,
        style,
      });
      if (!next.success) {
        setMessage(
          'Enter up to five colours as six-digit hex values, such as #234567.'
        );
        return false;
      }
      const logo = file
        ? (await upload.mutateAsync(file)).fileId
        : remove
          ? undefined
          : kit.logo;
      await updateIdeaKit({ data: { id, kit: { ...next.data, logo } } });
      await refresh();
      return true;
    },
    onSuccess: (saved) => {
      if (saved) {
        setFile(undefined);
        setRemove(false);
        setMessage('Brand kit saved. Unfold will use it for new media.');
      }
    },
  });
  return (
    <form
      className="grid max-w-2xl gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        setMessage('');
        save.mutate();
      }}
    >
      <div>
        <h2 className="font-heading text-xl font-semibold">Brand kit</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          All fields are optional. Your original evidence and previous media
          versions stay as they were.
        </p>
      </div>
      <fieldset
        disabled={busy || save.isPending}
        className="grid min-w-0 gap-4 sm:grid-cols-2 sm:items-start"
      >
        <label
          htmlFor={`${fieldId}-name`}
          className="grid gap-1.5 text-sm font-medium"
        >
          Brand name
          <Input
            id={`${fieldId}-name`}
            value={name}
            maxLength={120}
            onChange={(event) => setName(event.target.value)}
          />
        </label>
        <label
          htmlFor={`${fieldId}-colors`}
          className="grid gap-1.5 text-sm font-medium"
        >
          Colours
          <Input
            id={`${fieldId}-colors`}
            value={colors}
            placeholder="#234567, #F3E9D2"
            onChange={(event) => setColors(event.target.value)}
          />
        </label>
        <label
          htmlFor={`${fieldId}-fonts`}
          className="grid gap-1.5 text-sm font-medium"
        >
          Fonts
          <Input
            id={`${fieldId}-fonts`}
            value={fonts}
            maxLength={120}
            onChange={(event) => setFonts(event.target.value)}
          />
        </label>
        <label
          htmlFor={`${fieldId}-style`}
          className="grid gap-1.5 text-sm font-medium sm:col-span-2"
        >
          Visual style
          <Textarea
            id={`${fieldId}-style`}
            value={style}
            maxLength={240}
            onChange={(event) => setStyle(event.target.value)}
          />
        </label>
        <div className="grid gap-2 sm:col-span-2">
          {kit.logoUrl && !remove && (
            <img
              src={kit.logoUrl}
              alt="Saved brand logo"
              width={72}
              height={48}
              className="h-12 w-[72px] object-contain"
            />
          )}
          <label
            htmlFor={`${fieldId}-logo`}
            className="grid gap-1.5 text-sm font-medium"
          >
            Upload logo
            <Input
              id={`${fieldId}-logo`}
              key={kit.logo ?? 'no-logo'}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={(event) => {
                setFile(event.target.files?.[0]);
                setRemove(false);
              }}
            />
          </label>
          {(kit.logo || file) && !remove && (
            <Button
              size="sm"
              variant="ghost"
              className="justify-self-start"
              onClick={() => {
                setFile(undefined);
                setRemove(true);
              }}
            >
              Remove logo
            </Button>
          )}
        </div>
      </fieldset>
      <Button
        type="submit"
        className="justify-self-start"
        disabled={busy}
        loading={save.isPending}
      >
        {upload.isPending ? 'Uploading logo' : 'Save brand kit'}
      </Button>
      {message && (
        <p role="status" className="text-sm text-muted-foreground">
          {message}
        </p>
      )}
      {save.error && (
        <p role="alert" className="text-sm text-destructive">
          {errorMessage(save.error)}
        </p>
      )}
    </form>
  );
}

export function CampaignIdeaWorkspace({
  id,
  viewerId,
  title,
}: {
  id: string;
  viewerId: string;
  title: string;
}) {
  const navigate = useNavigate();
  const client = useQueryClient();
  const query = useQuery(ideaCampaignQuery(viewerId, id));
  const [view, setView] = useState<'ideas' | 'kit'>('ideas');
  const [chat, setChat] = useState(true);
  const [selected, setSelected] = useState<Platform | null>(null);
  const [draft, setDraft] = useState('');
  const [submitted, setSubmitted] = useState('');
  const panel = useId();
  const refresh = useCallback(async () => {
    await Promise.all([
      client.invalidateQueries({
        queryKey: ideaCampaignQuery(viewerId, id).queryKey,
      }),
      client.invalidateQueries({
        queryKey: designAccessQuery(viewerId).queryKey,
      }),
      client.invalidateQueries({
        queryKey: campaignsQuery(viewerId).queryKey,
        refetchType: 'none',
      }),
    ]);
  }, [client, id, viewerId]);
  const action = useMutation({
    mutationFn: (data: Action) =>
      sendIdeaAction({ data: { id, action: data } }),
    onSuccess: async () => {
      await refresh();
      setDraft('');
      setSubmitted('');
    },
  });
  const deletion = useMutation({
    mutationFn: () => removeIdeaCampaign({ data: id }),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: ['campaigns', viewerId] });
      await navigate({ to: '/studio/campaigns', replace: true });
    },
  });
  useEffect(() => {
    const handle = (event: KeyboardEvent) => {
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
      setChat((open) => !open);
    };
    window.addEventListener('keydown', handle);
    return () => window.removeEventListener('keydown', handle);
  }, []);
  const { data } = query;
  const board = data?.board;
  const running =
    board && ['reading', 'searching', 'writing'].includes(board.step);
  const busy = Boolean(running || action.isPending || deletion.isPending);
  const ideas = data?.ideas ?? [];
  const filtered = selected
    ? ideas.filter(({ idea }) => idea.platform === selected)
    : ideas;
  const media = data?.media ?? [];
  const activeMedia = media.filter(
    ({ status }) => status === 'starting' || status === 'running'
  );
  const completed = filtered.filter(({ id: ideaId }) =>
    media.some((item) => item.ideaId === ideaId && item.status === 'done')
  ).length;
  const editingEnabled = Boolean(board?.evidence && !busy);
  const progressText =
    board?.step === 'reading'
      ? 'Reading public website pages'
      : board?.step === 'searching'
        ? 'Checking public web sources'
        : 'Writing source-backed ideas';
  function send(request: string) {
    const text = request.trim();
    if (!editingEnabled || !text) return;
    const position = Number(text.match(/\bidea\s*#?(\d+)\b/i)?.[1]);
    setSubmitted(text);
    action.mutate(
      position > 0
        ? { action: 'revise', position, request: text }
        : { action: 'more', platform: selected, request: text }
    );
  }
  return (
    <main className="flex min-h-dvh min-w-0 flex-col bg-background lg:h-dvh">
      <header className="flex flex-wrap items-center gap-2 border-b bg-card px-3 py-2 sm:px-4">
        <Link
          to="/studio/campaigns"
          aria-label="Back to Campaigns"
          title="Back to Campaigns"
          className={buttonVariants({ size: 'icon-sm', variant: 'ghost' })}
        >
          <PendingIcon to="/studio/campaigns">
            <ArrowLeft />
          </PendingIcon>
        </Link>
        <ConversationToggle
          open={chat}
          controls={panel}
          shortcut="H"
          onClick={() => setChat(!chat)}
        />
        <h1 className="min-w-16 flex-1 truncate text-sm font-medium">
          {board?.kit.name || title}
        </h1>
        <Button
          size="icon-sm"
          variant="ghost"
          aria-label="Edit campaign name in Brand kit"
          onClick={() => setView('kit')}
        >
          <Pencil />
        </Button>
        <div
          className="order-last flex w-full items-center justify-center gap-1 sm:order-none sm:w-auto"
          aria-label="Campaign view"
        >
          <Button
            size="sm"
            variant={view === 'ideas' ? 'secondary' : 'ghost'}
            aria-pressed={view === 'ideas'}
            onClick={() => setView('ideas')}
          >
            Ideas
          </Button>
          <Button
            size="sm"
            variant={view === 'kit' ? 'secondary' : 'ghost'}
            aria-pressed={view === 'kit'}
            onClick={() => setView('kit')}
          >
            Brand kit
          </Button>
        </div>
        <div className="ml-auto flex shrink-0 items-center gap-1.5">
          <CreditGuide />
          <Dialog>
            <DialogTrigger
              render={
                <Button
                  size="icon-sm"
                  variant="ghost"
                  aria-label="Delete campaign"
                  disabled={busy || activeMedia.length > 0}
                />
              }
            >
              <Trash2 />
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Delete this campaign?</DialogTitle>
                <DialogDescription>
                  This removes its ideas and media history from your library. It
                  can’t be undone.
                </DialogDescription>
              </DialogHeader>
              {deletion.error && (
                <p role="alert" className="text-sm text-destructive">
                  {errorMessage(deletion.error)}
                </p>
              )}
              <Button
                variant="destructive"
                loading={deletion.isPending}
                onClick={() => deletion.mutate()}
              >
                Delete campaign
              </Button>
            </DialogContent>
          </Dialog>
          <div className="sight-avatar-only">
            <AccountButton settingsTo="/settings" />
          </div>
        </div>
      </header>
      {activeMedia
        .filter(({ jobId }) => jobId)
        .map((run) => (
          <CampaignMediaWatcher key={run.id} run={run} refresh={refresh} />
        ))}
      {!data ? (
        <div className="p-5">
          {query.isPending ? (
            <Skeleton className="h-32 w-full" />
          ) : (
            <p role="status">
              {query.isError
                ? errorMessage(query.error)
                : 'This campaign is no longer in your library.'}
            </p>
          )}
          {query.isError && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => void query.refetch()}
            >
              Try again
            </Button>
          )}
        </div>
      ) : (
        <div
          className={cn('grid min-h-0 flex-1 items-stretch', {
            'lg:grid-cols-[minmax(0,320px)_minmax(0,1fr)]': chat,
          })}
        >
          <ConversationPanel
            id={panel}
            className={cn(
              'flex max-h-[46dvh] flex-col gap-3 border-b bg-card p-3 lg:max-h-none lg:border-r lg:border-b-0',
              { hidden: !chat }
            )}
          >
            <ConversationHeader className="min-h-7 text-sm font-medium">
              Conversation
            </ConversationHeader>
            <ConversationLog className="flex-1 space-y-3 px-2 text-sm">
              <p>
                <a
                  href={data.website}
                  target="_blank"
                  rel="noreferrer"
                  className="break-all underline underline-offset-2"
                >
                  {new URL(data.website).hostname}
                </a>
              </p>
              {running ? (
                <p className="flex items-center gap-2">
                  <Spinner />
                  {progressText}
                </p>
              ) : (
                <p className="flex items-center gap-2 text-muted-foreground">
                  <Check className="size-4 shrink-0" />
                  {data.board.pages ?? 0} public pages read
                </p>
              )}
              {board?.evidence && <p>{board.evidence.description.excerpt}</p>}
              {data.board.step === 'ready' && !data.board.messages?.length && (
                <p>
                  Your post ideas are ready. Generate only the ones you like.
                </p>
              )}
              {data.board.messages?.map((item, index) => (
                <div key={index} className="grid gap-2">
                  <p className="justify-self-end rounded-lg bg-muted px-3 py-2 wrap-break-word">
                    {item.request}
                  </p>
                  <p>{item.reply}</p>
                </div>
              ))}
              {(data.board.request || submitted) && busy && (
                <p className="justify-self-end rounded-lg bg-muted px-3 py-2 wrap-break-word">
                  {data.board.request || submitted}
                </p>
              )}
            </ConversationLog>
            {board?.evidence && (
              <ConversationComposer
                className="gap-2"
                onSubmit={(event) => {
                  event.preventDefault();
                  send(draft);
                }}
              >
                <div className="flex items-end gap-1.5 rounded-lg border bg-background p-1.5">
                  <Textarea
                    aria-label="Ask for ideas or edits"
                    placeholder="Make idea 2 funnier…"
                    value={draft}
                    maxLength={350}
                    onChange={(event) => setDraft(event.target.value)}
                    className="max-h-24 min-h-10 flex-1"
                  />
                  <ConversationSend
                    disabled={!editingEnabled || !draft.trim()}
                    loading={action.isPending}
                  />
                </div>
                <ConversationDisclaimer className="px-1" />
              </ConversationComposer>
            )}
          </ConversationPanel>
          <div className="min-w-0 overflow-y-auto bg-background">
            <Reveal className="mx-auto flex min-h-full w-full max-w-[1600px] flex-col gap-4 p-3 sm:p-5">
              {query.isError && (
                <p role="alert" className="text-sm text-destructive">
                  Couldn’t refresh this campaign.{' '}
                  <button
                    type="button"
                    className="underline"
                    onClick={() => void query.refetch()}
                  >
                    Try again
                  </button>
                </p>
              )}
              {action.error && (
                <p role="alert" className="text-sm text-destructive">
                  {errorMessage(action.error)}
                </p>
              )}
              {board?.note && (
                <p role="alert" className="text-sm text-destructive">
                  {board.note}
                </p>
              )}
              {view === 'kit' && running && !board?.evidence ? (
                <p className="flex items-center gap-2 text-sm" role="status">
                  <Spinner /> {progressText}
                </p>
              ) : view === 'kit' ? (
                <KitEditor
                  id={id}
                  kit={data.board.kit}
                  busy={busy}
                  refresh={refresh}
                />
              ) : (
                <>
                  <div className="flex flex-wrap items-center gap-2 rounded-lg border bg-card px-3 py-2">
                    {data.board.kit.logoUrl && (
                      <img
                        src={data.board.kit.logoUrl}
                        alt="Brand logo"
                        width={32}
                        height={24}
                        className="h-6 w-8 object-contain"
                      />
                    )}
                    <strong className="text-sm">
                      {data.board.kit.name || title}
                    </strong>
                    <span className="text-xs wrap-break-word text-muted-foreground">
                      {[
                        data.board.kit.colors.join(', '),
                        data.board.kit.fonts,
                        data.board.kit.style,
                      ]
                        .filter(Boolean)
                        .join(' / ') || 'Neutral art direction'}
                    </span>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="ml-auto"
                      onClick={() => setView('kit')}
                    >
                      Edit brand kit
                    </Button>
                  </div>
                  {board?.evidence && (
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div
                        className="flex flex-wrap items-center gap-1"
                        aria-label="Filter ideas by platform"
                      >
                        {([null, ...board.platforms] as const).map(
                          (platform) => (
                            <Button
                              key={platform ?? 'all'}
                              size="sm"
                              variant={
                                selected === platform ? 'secondary' : 'ghost'
                              }
                              aria-pressed={selected === platform}
                              onClick={() => setSelected(platform)}
                            >
                              {platform ? platforms[platform] : 'All'} (
                              {platform
                                ? ideas.filter(
                                    ({ idea }) => idea.platform === platform
                                  ).length
                                : ideas.length}
                              )
                            </Button>
                          )
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs text-muted-foreground">
                          {filtered.length}{' '}
                          {filtered.length === 1 ? 'idea' : 'ideas'},{' '}
                          {completed} generated
                        </span>
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={!editingEnabled}
                          loading={action.isPending}
                          onClick={() =>
                            action.mutate({
                              action: 'more',
                              platform: selected,
                            })
                          }
                        >
                          <Plus /> More ideas (free)
                        </Button>
                      </div>
                    </div>
                  )}
                  {!filtered.length && (
                    <div className="max-w-xl space-y-3 rounded-lg border bg-card p-4 text-sm">
                      {running ? (
                        <p className="flex items-center gap-2" role="status">
                          <Spinner />
                          {progressText}
                        </p>
                      ) : board?.clarification ? (
                        <>
                          <h2 className="font-medium">
                            Is this your business?
                          </h2>
                          <p>
                            {board.clarification.name.excerpt}:{' '}
                            {board.clarification.description.excerpt}
                          </p>
                          <Button
                            size="sm"
                            disabled={busy}
                            loading={action.isPending}
                            onClick={() => action.mutate({ action: 'confirm' })}
                          >
                            Yes, write ideas
                          </Button>
                        </>
                      ) : board?.step === 'limited' ||
                        board?.step === 'failed' ? (
                        <>
                          <p>
                            {board.scanNote ||
                              'Unfold couldn’t finish this pass.'}
                          </p>
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={busy}
                            onClick={() => action.mutate({ action: 'retry' })}
                          >
                            Try again
                          </Button>
                        </>
                      ) : (
                        <p>
                          No ideas in this view. Use More ideas to add another
                          batch.
                        </p>
                      )}
                    </div>
                  )}
                  <IdeaGrid
                    data={data}
                    filtered={filtered}
                    busy={busy}
                    refresh={refresh}
                  />
                </>
              )}
              <footer className="mt-auto pt-2">
                <PrivacyChoices className="text-xs text-muted-foreground hover:underline" />
              </footer>
            </Reveal>
          </div>
        </div>
      )}
    </main>
  );
}

function IdeaGrid({
  data,
  filtered,
  busy,
  refresh,
}: {
  data: IdeaCampaign;
  filtered: IdeaCampaign['ideas'];
  busy: boolean;
  refresh: () => Promise<void>;
}) {
  const lastReply = data.board.messages?.at(-1)?.reply ?? '';
  const changed = Number(lastReply.match(/^Updated idea (\d+)\.$/)?.[1]);
  return (
    <div className="@container grid items-stretch gap-3">
      <div className="grid items-stretch gap-3 @min-[540px]:grid-cols-2 @min-[900px]:grid-cols-3">
        {filtered.map((row) => (
          <div key={row.id} className="grid min-w-0 items-stretch">
            <CampaignIdeaCard
              key={
                row.position === changed
                  ? `${row.id}:${row.idea.hook}:${row.idea.basePrompt}`
                  : row.id
              }
              campaign={data.id}
              row={row}
              kit={data.board.kit}
              history={data.media.filter((run) => run.ideaId === row.id)}
              busy={busy}
              refresh={refresh}
            />
          </div>
        ))}
      </div>
    </div>
  );
}
