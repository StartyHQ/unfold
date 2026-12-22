import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate } from '@tanstack/react-router';
import { ArrowLeft, Check } from 'lucide-react';
import { useCallback, useEffect, useId, useState } from 'react';
import { cn } from 'cn';
import { PendingIcon } from '@/components/page-pending';
import { Reveal } from '@/components/reveal';
import { Button, buttonVariants } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { toast } from '@/components/ui/toast';
import {
  campaignIdeaCosts,
  formats,
  making,
  originalDraft,
  platformMediaFormat,
  platformOrder,
  platforms,
  type Platform,
} from '@/lib/campaign-ideas';
import {
  generateIdeaMedia,
  ideaCampaignQuery,
  sendIdeaAction,
  type IdeaCampaign,
} from '@/lib/campaign-ideas.functions';
import { campaignsQuery } from '@/lib/campaigns.functions';
import { designAccessQuery } from '@/lib/design-plans.functions';
import { errorMessage } from '@/lib/public-error';
import { BusinessSentence, CampaignBusiness } from './campaign-business';
import { CampaignMediaWatcher } from './campaign-idea-card';
import { CampaignOneIdea } from './campaign-one-idea';
import { CampaignPlatformLogo } from './campaign-platform-logo';
import {
  readyPlatformMedia,
  type CampaignIdeaRow,
} from '@/lib/campaign-platform-media';
import { CampaignPlatformPreview } from './campaign-platform-preview';
import {
  ConversationComposer,
  ConversationDisclaimer,
  ConversationEdge,
  ConversationLog,
  ConversationSend,
  ConversationToggle,
} from './conversation-panel';
import { ProjectMenu } from './project-menu';

type Action = Parameters<typeof sendIdeaAction>[0]['data']['action'];
const pendingSteps = ['reading', 'searching', 'profiling', 'writing'];

export function CampaignV2Workspace({
  id,
  viewerId,
  title,
  view,
  focused,
  platform,
  filter,
}: {
  id: string;
  viewerId: string;
  title: string;
  view?: 'business';
  focused?: string;
  platform?: Platform;
  filter?: Platform;
}) {
  const navigate = useNavigate();
  const client = useQueryClient();
  const query = useQuery(ideaCampaignQuery(viewerId, id));
  const ideasView = view !== 'business';
  const [chat, setChat] = useState<boolean>();
  const [draft, setDraft] = useState('');
  const chatId = useId();
  const [pastChats, setPastChats] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [added, setAdded] = useState<Platform[]>([]);
  useEffect(() => {
    const toggle = (event: KeyboardEvent) => {
      if (
        event.key.toLowerCase() !== 'h' ||
        event.repeat ||
        event.altKey ||
        event.ctrlKey ||
        event.metaKey ||
        (event.target instanceof HTMLElement &&
          event.target.closest(
            'input,textarea,select,[contenteditable],[role=dialog]'
          ))
      )
        return;
      event.preventDefault();
      setChat(
        (current) =>
          !(current ?? window.matchMedia('(min-width: 1024px)').matches)
      );
    };
    window.addEventListener('keydown', toggle);
    return () => window.removeEventListener('keydown', toggle);
  }, []);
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
    mutationFn: (change: Action) =>
      sendIdeaAction({ data: { id, action: change } }),
    onSuccess: async () => {
      setDraft('');
      await refresh();
    },
  });
  const batch = useMutation({
    mutationFn: async (
      rows: { row: CampaignIdeaRow; platform: Platform }[]
    ) => {
      const started: string[] = [];
      const errors: string[] = [];
      for (const { row, platform } of rows) {
        try {
          await generateIdeaMedia({
            data: {
              id,
              ideaId: row.id,
              format: platformMediaFormat(row.idea, platform),
              platform,
            },
          });
          started.push(row.id);
        } catch (error) {
          errors.push(errorMessage(error));
        }
      }
      return { started, errors };
    },
    onSuccess: async ({ started, errors }) => {
      await refresh();
      if (errors.length)
        toast.add({
          title: started.length
            ? `Started ${started.length}; some posts didn’t start`
            : 'Couldn’t make the selected posts',
          description: errors[0],
          type: 'error',
        });
      else
        toast.add({
          title: `Making ${started.length} ${started.length === 1 ? 'post' : 'posts'}`,
          type: 'success',
        });
    },
  });
  const { data } = query;
  const board = data?.board;
  const active = data?.media.filter(making) ?? [];
  const busy = Boolean(
    (board && pendingSteps.includes(board.step)) || action.isPending
  );
  const detail = ideasView
    ? data?.ideas.find((row) => row.id === focused)
    : undefined;
  const choices = platformOrder.filter((item) =>
    board?.platforms.includes(item)
  );
  const currentFilter = filter && choices.includes(filter) ? filter : undefined;
  const selected =
    platform && choices.includes(platform)
      ? platform
      : (currentFilter ?? detail?.idea.platform);
  const studying =
    data &&
    (!board?.profile || (data.ideas.length === 0 && board.step !== 'ready'));
  async function show(
    next: {
      view?: 'business';
      idea?: string;
      platform?: Platform;
      filter?: Platform;
    },
    focus?: string
  ) {
    await navigate({
      to: '/studio/campaigns/$campaignId',
      params: { campaignId: id },
      search: next,
      resetScroll: false,
    });
    if (focus)
      requestAnimationFrame(() => {
        (
          document.getElementById(focus) ??
          document.getElementById('campaign-posts')
        )?.focus();
      });
  }
  function send(value: string) {
    const request = value.trim();
    if (!request || busy) return;
    action.mutate(
      detail
        ? { action: 'revise', position: detail.position, request }
        : { action: 'more', platform: null, request }
    );
  }
  if (data && detail && selected && !studying)
    return (
      <>
        {active
          .filter(({ jobId }) => jobId)
          .map((run) => (
            <CampaignMediaWatcher key={run.id} run={run} refresh={refresh} />
          ))}
        <CampaignOneIdea
          key={detail.id}
          campaign={id}
          viewerId={viewerId}
          row={detail}
          brand={data.board.kit.name || data.board.profile?.name || title}
          history={data.media.filter(({ ideaId }) => ideaId === detail.id)}
          choices={choices}
          platform={selected}
          select={(next) =>
            void show({
              idea: detail.id,
              filter: currentFilter,
              platform: next,
            })
          }
          busy={busy || batch.isPending}
          refresh={refresh}
          close={() =>
            void show({ filter: currentFilter }, `idea-${detail.id}`)
          }
        />
      </>
    );
  return (
    <main
      className={cn(
        'campaign-workbench calm-ui flex min-w-0 flex-col',
        studying ? 'min-h-dvh' : 'h-dvh'
      )}
    >
      <header
        className={cn(
          'relative flex min-h-14 shrink-0 flex-wrap items-center gap-2 border-b px-3 py-2 sm:px-5',
          studying ? 'border-transparent' : 'bg-card'
        )}
      >
        <Link
          to="/studio"
          search={{ product: 'campaigns' }}
          aria-label="Back to Campaigns"
          className={buttonVariants({ variant: 'ghost', size: 'icon-sm' })}
        >
          <PendingIcon to="/studio">
            <ArrowLeft />
          </PendingIcon>
        </Link>
        <div className="min-w-0 flex-1 sm:max-w-[34%]">
          <ProjectMenu
            project={{ id, kind: 'website' }}
            title={data?.title || title}
            viewerId={viewerId}
            header
            onHistory={
              studying
                ? undefined
                : () => {
                    setChat(true);
                    setPastChats(true);
                    requestAnimationFrame(() =>
                      document
                        .getElementById(chatId)
                        ?.querySelector<HTMLElement>('[role=log]')
                        ?.focus()
                    );
                  }
            }
          />
        </div>
        {!studying && board?.profile && (
          <div
            className="order-last mx-auto flex w-fit items-center gap-1 rounded-xl bg-muted p-1 sm:absolute sm:left-1/2 sm:-translate-x-1/2"
            aria-label="Campaign view"
          >
            <Button
              size="sm"
              variant={ideasView ? 'outline' : 'ghost'}
              aria-pressed={ideasView}
              onClick={() => void show({ filter: currentFilter })}
            >
              Posts
            </Button>
            <Button
              size="sm"
              variant={!ideasView ? 'outline' : 'ghost'}
              aria-pressed={!ideasView}
              onClick={() =>
                void show({ view: 'business', filter: currentFilter })
              }
            >
              Business
            </Button>
          </div>
        )}
        <div className="ml-auto flex shrink-0 items-center gap-1">
          {!studying && (
            <>
              {board?.profile && (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    setAdded([]);
                    setMoreOpen(true);
                  }}
                >
                  More ideas
                </Button>
              )}
              <ConversationToggle
                className={cn(
                  'lg:hidden',
                  !chat && 'fixed bottom-5 left-5 z-10'
                )}
                controls={chatId}
                open={chat ?? false}
                onClick={() => setChat((current) => !(current ?? false))}
              />
              <ConversationToggle
                className={cn(
                  'hidden items-center lg:inline-flex',
                  chat === false && 'fixed bottom-7 left-7 z-10'
                )}
                controls={chatId}
                open={chat ?? true}
                onClick={() => setChat((current) => !(current ?? true))}
              />
            </>
          )}
        </div>
      </header>
      {active
        .filter(({ jobId }) => jobId)
        .map((run) => (
          <CampaignMediaWatcher key={run.id} run={run} refresh={refresh} />
        ))}
      {(query.isError || action.error || board?.note) && (
        <div
          className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2 text-sm"
          role="alert"
        >
          <span>
            {query.isError
              ? 'Couldn’t refresh this campaign.'
              : action.error
                ? errorMessage(action.error)
                : board?.note}
          </span>
          {query.isError ? (
            <Button
              size="sm"
              variant="outline"
              onClick={() => void query.refetch()}
            >
              Try again
            </Button>
          ) : board?.step === 'failed' ? (
            <Button
              size="sm"
              variant="outline"
              loading={action.isPending}
              onClick={() => action.mutate({ action: 'retry' })}
            >
              Try again
            </Button>
          ) : null}
        </div>
      )}
      {!data ? (
        query.isPending ? (
          <Skeleton className="mx-auto mt-20 h-64 w-4/5 max-w-4xl" />
        ) : !query.isError ? (
          <p className="p-6">This campaign is no longer in your library.</p>
        ) : null
      ) : studying ? (
        <CampaignStudy
          data={data}
          running={busy}
          run={(next) => action.mutate(next)}
        />
      ) : (
        <div
          className={cn(
            'grid min-h-0 flex-1 items-stretch gap-4 px-4 pb-4 lg:px-7 lg:pb-7',
            chat === true && 'max-lg:grid-rows-[auto_minmax(0,1fr)]',
            chat !== false && 'lg:grid-cols-[320px_minmax(0,1fr)]'
          )}
        >
          <aside
            id={chatId}
            className={cn(
              'relative min-h-0 min-w-0 flex-col items-stretch gap-3 rounded-xl bg-card p-4',
              chat === undefined ? 'hidden lg:flex' : chat ? 'flex' : 'hidden'
            )}
            aria-label="Campaign conversation"
          >
            <ConversationEdge close={() => setChat(false)} />
            {pastChats && (
              <Link
                to="/studio"
                search={{ product: 'campaigns' }}
                className="text-sm underline"
              >
                New campaign
              </Link>
            )}
            <ConversationLog
              tabIndex={0}
              className="max-h-52 flex-1 space-y-3 overflow-y-auto text-sm lg:max-h-none"
            >
              <p className="ml-auto w-fit max-w-full rounded-xl bg-muted px-3 py-2 wrap-break-word">
                {new URL(data.website).hostname}
              </p>
              {data.board.profile && (
                <p>
                  {data.board.profile.name} offers{' '}
                  {data.board.profile.what.text} to{' '}
                  {data.board.profile.who.text}. The sketches are grouped around{' '}
                  {new Intl.ListFormat('en', { style: 'long' }).format(
                    data.board.profile.themes.map(({ title }) => title)
                  )}
                  .
                </p>
              )}
              {data.board.messages?.map((message, i) => (
                <div key={i} className="grid gap-2 wrap-break-word">
                  <p className="w-fit justify-self-end rounded-xl bg-muted px-3 py-2">
                    {message.request}
                  </p>
                  <p>{message.reply}</p>
                </div>
              ))}
              {busy && board?.step === 'writing' && (
                <p role="status" className="text-muted-foreground">
                  Reworking the sketches…
                </p>
              )}
            </ConversationLog>
            {ideasView && (
              <ConversationComposer
                className="gap-2"
                onSubmit={(event) => {
                  event.preventDefault();
                  send(draft);
                }}
              >
                <div className="flex flex-wrap items-center gap-1.5">
                  {(detail
                    ? ['Shorter caption', 'Focus on the process']
                    : ['More ideas', 'Less video']
                  ).map((text) => (
                    <Button
                      key={text}
                      size="sm"
                      variant="outline"
                      disabled={busy}
                      onClick={() => send(text)}
                    >
                      {text}
                    </Button>
                  ))}
                </div>
                <div className="flex items-end gap-1 rounded-xl border p-1.5">
                  <Textarea
                    aria-label={
                      detail ? 'Change this idea' : 'Ask for more ideas'
                    }
                    placeholder={
                      detail ? 'Change this idea' : 'Ask for something else'
                    }
                    className="max-h-24 min-h-9 flex-1 border-0 bg-transparent"
                    value={draft}
                    maxLength={350}
                    onChange={(event) => setDraft(event.target.value)}
                  />
                  <ConversationSend
                    loading={action.isPending}
                    disabled={busy || !draft.trim()}
                  />
                </div>
                <ConversationDisclaimer />
              </ConversationComposer>
            )}
          </aside>
          <div className="flex min-h-0 min-w-0 flex-col items-stretch">
            <div className="min-h-0 flex-1 overflow-y-auto">
              {!ideasView ? (
                <CampaignBusiness
                  data={data}
                  busy={busy || batch.isPending}
                  correct={(part, option) =>
                    action.mutate({ action: 'profile', part, option })
                  }
                  refresh={refresh}
                />
              ) : (
                <section
                  id="campaign-posts"
                  tabIndex={-1}
                  aria-label="Campaign posts"
                  className="mx-auto w-full max-w-[55rem] px-1 py-3 sm:px-3"
                >
                  <h1 className="sr-only">Campaign posts</h1>
                  <div
                    aria-label="Filter posts by platform"
                    className="mb-4 flex items-center gap-2 overflow-x-auto px-1 py-1 sm:justify-center"
                  >
                    <Button
                      size="xl"
                      variant={currentFilter ? 'ghost' : 'secondary'}
                      aria-pressed={!currentFilter}
                      onClick={() => void show({})}
                    >
                      All
                    </Button>
                    {choices.map((choice) => (
                      <Button
                        key={choice}
                        size={currentFilter === choice ? 'xl' : 'icon-xl'}
                        variant={
                          currentFilter === choice ? 'secondary' : 'ghost'
                        }
                        aria-label={platforms[choice]}
                        aria-pressed={currentFilter === choice}
                        onClick={() => void show({ filter: choice })}
                      >
                        <CampaignPlatformLogo
                          platform={choice}
                          decorative
                          className={cn(
                            'size-7',
                            currentFilter &&
                              currentFilter !== choice &&
                              'opacity-40'
                          )}
                        />
                        {currentFilter === choice && platforms[choice]}
                      </Button>
                    ))}
                  </div>
                  <div
                    className={cn(
                      'grid min-w-0 grid-cols-1 items-start gap-x-5 gap-y-6 sm:grid-cols-2',
                      (!currentFilter ||
                        currentFilter === 'instagram' ||
                        currentFilter === 'tiktok') &&
                        'lg:grid-cols-3'
                    )}
                  >
                    {data.ideas.length === 0 && (
                      <p className="col-span-full text-sm text-muted-foreground">
                        No posts yet. Ask in chat for more ideas.
                      </p>
                    )}
                    {data.ideas.map((row) => {
                      const target = currentFilter ?? row.idea.platform;
                      const runs = data.media.filter(
                        ({ ideaId }) => ideaId === row.id
                      );
                      const pending = runs.some(making);
                      const result = readyPlatformMedia(runs, target).at(-1);
                      const format =
                        formats[platformMediaFormat(row.idea, target)];
                      const cost = campaignIdeaCosts[format.kind];
                      const atCapacity =
                        active.filter((run) => run.kind === format.kind)
                          .length >= (format.kind === 'image' ? 3 : 1);
                      return (
                        <article className="min-w-0" key={row.id}>
                          <button
                            type="button"
                            id={`idea-${row.id}`}
                            className="block w-full overflow-hidden rounded-xl text-left focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
                            aria-label={`Open post: ${row.idea.hook}`}
                            onClick={() =>
                              void show(
                                {
                                  idea: row.id,
                                  filter: currentFilter,
                                  platform: target,
                                },
                                'campaign-detail-back'
                              )
                            }
                          >
                            <CampaignPlatformPreview
                              platform={target}
                              result={result}
                              draft={
                                row.platformDrafts[target] ??
                                originalDraft(row.idea, target)
                              }
                              title={row.idea.hook}
                              brand={data.board.kit.name || title}
                              pending={pending}
                              videoIdea={format.kind === 'video'}
                            />
                          </button>
                          <div className="mt-2 flex items-center justify-between gap-2 text-sm text-muted-foreground">
                            <CampaignPlatformLogo
                              platform={target}
                              className="size-5"
                            />
                            <span className="font-medium text-foreground">
                              {pending ? 'Making' : result ? 'Ready' : 'Idea'}
                            </span>
                          </div>
                          {!pending &&
                            !result &&
                            runs.filter((run) => run.kind === format.kind)
                              .length < 3 && (
                              <Button
                                className="mt-2"
                                variant="outline"
                                size="sm"
                                disabled={busy || atCapacity || batch.isPending}
                                loading={
                                  batch.isPending &&
                                  batch.variables?.[0]?.row.id === row.id
                                }
                                onClick={() =>
                                  batch.mutate([{ row, platform: target }])
                                }
                              >
                                Make it, {cost}{' '}
                                {cost === 1 ? 'credit' : 'credits'}
                              </Button>
                            )}
                        </article>
                      );
                    })}
                  </div>
                </section>
              )}
            </div>
          </div>
        </div>
      )}
      <Dialog open={moreOpen} onOpenChange={setMoreOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>More ideas</DialogTitle>
            <DialogDescription>
              Write more posts from this campaign’s Business details. You can
              also add another platform.
            </DialogDescription>
          </DialogHeader>
          <div
            className="flex flex-wrap items-center gap-2"
            aria-label="Add platforms"
          >
            {platformOrder
              .filter((choice) => !choices.includes(choice))
              .map((choice) => (
                <Button
                  key={choice}
                  size="xl"
                  variant={added.includes(choice) ? 'secondary' : 'outline'}
                  aria-pressed={added.includes(choice)}
                  onClick={() =>
                    setAdded((old) =>
                      old.includes(choice)
                        ? old.filter((item) => item !== choice)
                        : [...old, choice]
                    )
                  }
                >
                  <CampaignPlatformLogo
                    platform={choice}
                    decorative
                    className={cn({ 'opacity-40': !added.includes(choice) })}
                  />{' '}
                  {platforms[choice]}
                </Button>
              ))}
          </div>
          {action.error && (
            <p role="alert" className="text-sm text-destructive">
              {errorMessage(action.error)}
            </p>
          )}
          <Button
            loading={action.isPending}
            disabled={busy}
            onClick={() =>
              action.mutate(
                {
                  action: 'more',
                  platform: added[0] ?? currentFilter ?? null,
                  addPlatforms: added.length ? added : undefined,
                },
                { onSuccess: () => setMoreOpen(false) }
              )
            }
          >
            Write more ideas
          </Button>
        </DialogContent>
      </Dialog>
    </main>
  );
}

function CampaignStudy({
  data,
  running,
  run,
}: {
  data: IdeaCampaign;
  running: boolean;
  run: (action: Action) => void;
}) {
  const { board } = data;
  const pages = board.studyPages ?? [];
  return (
    <Reveal className="mx-auto grid w-full max-w-[66rem] justify-items-center gap-9 p-5 pt-14 text-center sm:gap-14 sm:pt-24">
      {pages.length ? (
        <ul className="grid w-full grid-cols-2 items-start justify-center gap-3 sm:grid-cols-[repeat(auto-fit,minmax(0,170px))] sm:gap-4">
          {pages.map((page) => (
            <li key={page.url} className="min-w-0">
              <div className="overflow-hidden rounded-xl bg-card text-left">
                {page.photo ? (
                  <img
                    src={page.photo.url}
                    alt={page.photo.shows}
                    width={170}
                    height={105}
                    referrerPolicy="no-referrer"
                    className="aspect-[17/10] w-full object-cover"
                  />
                ) : (
                  <div className="flex aspect-[17/10] items-end bg-muted p-3">
                    <span className="line-clamp-2 text-sm leading-tight font-semibold wrap-break-word">
                      {page.title}
                    </span>
                  </div>
                )}
                <div className="min-h-24 space-y-2 p-3" aria-hidden="true">
                  <div className="h-2 w-4/5 rounded-full bg-muted" />
                  <div className="h-2 w-full rounded-full bg-muted" />
                  <div className="h-2 w-1/2 rounded-full bg-muted" />
                </div>
              </div>
              <span className="mt-2 inline-flex max-w-full items-center gap-1 text-xs font-medium">
                <span className="truncate" title={page.title}>
                  {page.title}
                </span>
                <Check className="size-3 shrink-0" aria-label="Read" />
              </span>
            </li>
          ))}
        </ul>
      ) : (
        running && (
          <div
            aria-hidden="true"
            className="grid w-full max-w-xl grid-cols-3 items-stretch gap-4"
          >
            <Skeleton className="aspect-[4/5] rounded-xl" />
            <Skeleton className="aspect-[4/5] rounded-xl" />
            <Skeleton className="aspect-[4/5] rounded-xl" />
          </div>
        )
      )}
      <div className="w-full max-w-[49rem] space-y-6">
        <h2
          className="text-[clamp(2rem,5vw,3rem)] leading-tight font-semibold tracking-tight wrap-break-word"
          aria-live="polite"
        >
          {board.profile ? (
            <BusinessSentence profile={board.profile} />
          ) : board.step === 'searching' ? (
            'Checking public web sources'
          ) : board.step === 'profiling' ? (
            `Understanding ${board.kit.name || 'your business'}`
          ) : board.step === 'limited' || board.step === 'failed' ? (
            'We couldn’t verify enough details'
          ) : (
            'Studying your website'
          )}
        </h2>
        {running ? (
          <p className="text-sm text-muted-foreground" role="status">
            {board.profile
              ? 'Writing your sketches. Ideas open when they’re ready.'
              : 'Ideas open when your business study is ready.'}
          </p>
        ) : (
          board.step === 'limited' && (
            <div className="space-y-4 text-sm">
              <p className="mx-auto max-w-md text-muted-foreground">
                {board.clarification
                  ? 'We found these details in public sources. Are they about your business?'
                  : (board.scanNote ??
                    'Try a public page that describes what your business offers.')}
              </p>
              {board.clarification && (
                <blockquote className="mx-auto max-w-md rounded-xl bg-card p-4 text-left">
                  {board.clarification.description.excerpt}
                  <br />
                  <a
                    className="underline focus-visible:outline-2 focus-visible:outline-ring"
                    href={board.clarification.description.url}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Source
                  </a>
                </blockquote>
              )}
              <div className="flex flex-wrap items-center justify-center gap-2">
                {board.clarification && (
                  <Button
                    loading={running}
                    onClick={() => run({ action: 'confirm' })}
                  >
                    Yes, use these details
                  </Button>
                )}
                <Button
                  variant="outline"
                  loading={running}
                  onClick={() => run({ action: 'retry' })}
                >
                  Read again
                </Button>
                <Link
                  to="/studio/campaigns"
                  className={buttonVariants({ variant: 'ghost' })}
                >
                  Try another page
                </Link>
              </div>
            </div>
          )
        )}
      </div>
    </Reveal>
  );
}
