import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate } from '@tanstack/react-router';
import { ArrowLeft, Check, Trash2 } from 'lucide-react';
import { useCallback, useId, useState } from 'react';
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
  DialogTrigger,
} from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { toast } from '@/components/ui/toast';
import {
  aspectOf,
  campaignIdeaCosts,
  formats,
  making,
  platforms,
  type Platform,
} from '@/lib/campaign-ideas';
import {
  generateIdeaMedia,
  ideaCampaignQuery,
  removeIdeaCampaign,
  sendIdeaAction,
  type IdeaCampaign,
} from '@/lib/campaign-ideas.functions';
import { campaignsQuery } from '@/lib/campaigns.functions';
import { designAccessQuery } from '@/lib/design-plans.functions';
import { errorMessage } from '@/lib/public-error';
import { AccountButton } from './account-button';
import { BusinessSentence, CampaignBusiness } from './campaign-business';
import { CampaignMediaWatcher } from './campaign-idea-card';
import {
  CampaignIdeaVisual,
  CampaignOneIdea,
  type CampaignIdeaRow,
} from './campaign-one-idea';
import {
  ConversationComposer,
  ConversationDisclaimer,
  ConversationLog,
  ConversationSend,
  ConversationToggle,
} from './conversation-panel';
import { CreditGuide } from './credit-guide';

type Action = Parameters<typeof sendIdeaAction>[0]['data']['action'];
const pendingSteps = ['reading', 'searching', 'profiling', 'writing'];

export function CampaignV2Workspace({
  id,
  viewerId,
  title,
  view,
  focused,
}: {
  id: string;
  viewerId: string;
  title: string;
  view?: 'business';
  focused?: string;
}) {
  const navigate = useNavigate();
  const client = useQueryClient();
  const query = useQuery(ideaCampaignQuery(viewerId, id));
  const ideasView = view !== 'business';
  const [chat, setChat] = useState<boolean>();
  const [filter, setFilter] = useState<Platform | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [draft, setDraft] = useState('');
  const chatId = useId();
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
  const remove = useMutation({
    mutationFn: () => removeIdeaCampaign({ data: id }),
    onSuccess: async () => {
      await client.invalidateQueries({
        queryKey: campaignsQuery(viewerId).queryKey,
      });
      await navigate({ to: '/studio/campaigns', replace: true });
    },
  });
  const batch = useMutation({
    mutationFn: async (rows: CampaignIdeaRow[]) => {
      const started: string[] = [];
      const errors: string[] = [];
      for (const row of rows) {
        try {
          await generateIdeaMedia({
            data: { id, ideaId: row.id, format: row.idea.format },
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
      setPicked((previous) => previous.filter((key) => !started.includes(key)));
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
    (board && pendingSteps.includes(board.step)) ||
    action.isPending ||
    remove.isPending
  );
  const detail = ideasView
    ? data?.ideas.find((row) => row.id === focused)
    : undefined;
  const studying =
    data &&
    (!board?.profile || (data.ideas.length === 0 && board.step !== 'ready'));
  const pickedRows =
    data?.ideas.filter(
      (row) =>
        picked.includes(row.id) &&
        !data.media.some(
          (run) =>
            run.ideaId === row.id && (making(run) || run.status === 'done')
        )
    ) ?? [];
  const cost = pickedRows.reduce(
    (total, row) => total + campaignIdeaCosts[formats[row.idea.format].kind],
    0
  );
  const wanted = (kind: 'image' | 'video') =>
    pickedRows.filter((row) => formats[row.idea.format].kind === kind).length;
  const fits = (kind: 'image' | 'video') =>
    wanted(kind) + active.filter((run) => run.kind === kind).length <=
    (kind === 'image' ? 3 : 1);
  const withinSlots = fits('image') && fits('video');
  async function show(
    next: { view?: 'business'; idea?: string },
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
          document.getElementById('campaign-idea-filters')
        )?.focus();
      });
  }
  function send(value: string) {
    const request = value.trim();
    if (!request || busy) return;
    action.mutate(
      detail
        ? { action: 'revise', position: detail.position, request }
        : { action: 'more', platform: filter, request }
    );
  }
  return (
    <main
      className={cn(
        'campaign-workbench flex min-w-0 flex-col',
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
          to="/studio/campaigns"
          aria-label="Back to Campaigns"
          className={buttonVariants({ variant: 'ghost', size: 'icon-sm' })}
        >
          <PendingIcon to="/studio/campaigns">
            <ArrowLeft />
          </PendingIcon>
        </Link>
        <h1 className="min-w-0 flex-1 truncate text-sm font-semibold sm:max-w-[34%]">
          {board?.kit.name || title}
        </h1>
        {!studying && board?.profile && (
          <div
            className="order-last mx-auto flex w-fit items-center gap-1 rounded-xl bg-muted p-1 sm:absolute sm:left-1/2 sm:-translate-x-1/2"
            aria-label="Campaign view"
          >
            <Button
              size="sm"
              variant={ideasView ? 'outline' : 'ghost'}
              aria-pressed={ideasView}
              onClick={() =>
                void show({}, detail ? `idea-${detail.id}` : undefined)
              }
            >
              Ideas
            </Button>
            <Button
              size="sm"
              variant={!ideasView ? 'outline' : 'ghost'}
              aria-pressed={!ideasView}
              onClick={() => void show({ view: 'business' })}
            >
              Business
            </Button>
          </div>
        )}
        <div className="ml-auto flex shrink-0 items-center gap-1">
          {!studying && (
            <>
              <ConversationToggle
                className="lg:hidden"
                controls={chatId}
                open={chat ?? false}
                onClick={() => setChat((current) => !(current ?? false))}
              />
              <ConversationToggle
                className="hidden items-center lg:inline-flex"
                controls={chatId}
                open={chat ?? true}
                onClick={() => setChat((current) => !(current ?? true))}
              />
            </>
          )}
          {!studying && <CreditGuide />}
          {data && (
            <Dialog>
              <DialogTrigger
                render={
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label="Delete campaign"
                    disabled={busy || active.length > 0}
                  />
                }
              >
                <Trash2 />
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Delete this campaign?</DialogTitle>
                  <DialogDescription>
                    Its saved sketches and media will be removed from your
                    library.
                  </DialogDescription>
                </DialogHeader>
                {remove.error && (
                  <p role="alert" className="text-sm text-destructive">
                    {errorMessage(remove.error)}
                  </p>
                )}
                <Button
                  variant="destructive"
                  loading={remove.isPending}
                  onClick={() => remove.mutate()}
                >
                  Delete campaign
                </Button>
              </DialogContent>
            </Dialog>
          )}
          {!studying && (
            <div className="sight-avatar-only">
              <AccountButton settingsTo="/settings" />
            </div>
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
            'grid min-h-0 flex-1 items-stretch',
            chat === true && 'max-lg:grid-rows-[auto_minmax(0,1fr)]',
            chat !== false && 'lg:grid-cols-[280px_minmax(0,1fr)]'
          )}
        >
          <aside
            id={chatId}
            className={cn(
              'min-h-0 min-w-0 flex-col items-stretch gap-3 border-b bg-card p-4 lg:border-r lg:border-b-0',
              chat === undefined ? 'hidden lg:flex' : chat ? 'flex' : 'hidden'
            )}
            aria-label="Campaign conversation"
          >
            <ConversationLog className="max-h-52 flex-1 space-y-3 overflow-y-auto text-sm lg:max-h-none">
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
              ) : detail ? (
                <CampaignOneIdea
                  key={detail.id}
                  campaign={id}
                  row={detail}
                  kit={data.board.kit}
                  history={data.media.filter(
                    ({ ideaId }) => ideaId === detail.id
                  )}
                  busy={busy || batch.isPending}
                  refresh={refresh}
                  close={() => void show({}, `idea-${detail.id}`)}
                />
              ) : (
                <div className="mx-auto w-full max-w-[84rem] space-y-6 p-4 sm:p-7">
                  <div
                    className="flex flex-wrap items-center gap-1.5"
                    aria-label="Filter ideas by platform"
                    tabIndex={-1}
                    id="campaign-idea-filters"
                  >
                    {[null, ...data.board.platforms].map((platform) => (
                      <Button
                        key={platform ?? 'all'}
                        size="lg"
                        variant={platform === filter ? 'default' : 'outline'}
                        aria-pressed={platform === filter}
                        onClick={() => setFilter(platform)}
                      >
                        {platform ? platforms[platform] : 'All'}
                      </Button>
                    ))}
                  </div>
                  {data.board.profile?.themes.map((theme, index) => {
                    const ideas = data.ideas.filter(
                      ({ idea }) =>
                        idea.theme === index &&
                        (!filter || idea.platform === filter)
                    );
                    return (
                      <section key={index} className="space-y-2.5 pb-2">
                        <h2 className="text-xl font-semibold tracking-tight sm:text-2xl">
                          {theme.title}
                        </h2>
                        {ideas.length === 0 ? (
                          <p className="text-sm text-muted-foreground">
                            No {filter ? `${platforms[filter]} ` : ''}ideas in
                            this theme.
                          </p>
                        ) : (
                          <div className="flex flex-wrap items-start gap-4">
                            {ideas.map((row) => {
                              const runs = data.media.filter(
                                ({ ideaId }) => ideaId === row.id
                              );
                              const pending = runs.some(making);
                              const result = runs.findLast(
                                ({ status, url }) => status === 'done' && url
                              );
                              const checked = pickedRows.some(
                                ({ id }) => id === row.id
                              );
                              const format = formats[row.idea.format];
                              const width =
                                format.aspect === '9:16'
                                  ? 157.5
                                  : format.aspect === '16:9'
                                    ? 497.78
                                    : 280;
                              return (
                                <article
                                  className="max-w-full min-w-0"
                                  key={row.id}
                                  style={{ width }}
                                >
                                  <div
                                    className="relative"
                                    style={{
                                      aspectRatio: aspectOf(row.idea.format),
                                    }}
                                  >
                                    <button
                                      type="button"
                                      id={`idea-${row.id}`}
                                      className={cn(
                                        'block size-full rounded-xl text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
                                        checked &&
                                          '-ring-offset-2 ring-2 ring-foreground'
                                      )}
                                      aria-label={`Open idea: ${row.idea.hook}`}
                                      onClick={() =>
                                        void show(
                                          { idea: row.id },
                                          'campaign-detail-back'
                                        )
                                      }
                                    >
                                      <CampaignIdeaVisual
                                        row={row}
                                        kit={data.board.kit}
                                        result={pending ? undefined : result}
                                        pending={pending}
                                      />
                                    </button>
                                    {!pending && !result && runs.length < 3 && (
                                      <Button
                                        size="icon-sm"
                                        variant="secondary"
                                        className={cn(
                                          'absolute top-2 right-2 rounded-full border bg-card text-muted-foreground',
                                          checked &&
                                            'border-transparent bg-campaign-lime text-campaign-ink'
                                        )}
                                        aria-label={`Pick idea: ${row.idea.hook}`}
                                        aria-pressed={checked}
                                        disabled={busy || batch.isPending}
                                        onClick={() =>
                                          setPicked((current) =>
                                            checked
                                              ? current.filter(
                                                  (key) => key !== row.id
                                                )
                                              : [...current, row.id]
                                          )
                                        }
                                      >
                                        <Check />
                                      </Button>
                                    )}
                                  </div>
                                  <div className="mt-2 flex items-baseline justify-between gap-2 text-sm text-muted-foreground">
                                    <span>
                                      {platforms[row.idea.platform]}{' '}
                                      {format.label.toLowerCase()}
                                    </span>
                                    {result && !pending && (
                                      <span className="font-medium text-foreground">
                                        Ready
                                      </span>
                                    )}
                                  </div>
                                </article>
                              );
                            })}
                          </div>
                        )}
                      </section>
                    );
                  })}
                </div>
              )}
            </div>
            {ideasView && !detail && (
              <div
                className="z-10 flex min-h-16 shrink-0 flex-wrap items-center justify-between gap-2 bg-campaign-ink px-4 py-3 text-campaign-on-ink sm:px-7"
                aria-label="Make selected posts"
              >
                <p className="text-sm" aria-live="polite">
                  {pickedRows.length
                    ? `${pickedRows.length} picked`
                    : 'Sketches are free. Pick the ones you want made.'}
                </p>
                {pickedRows.length > 0 && (
                  <Button
                    size="lg"
                    loading={batch.isPending}
                    disabled={busy || !withinSlots}
                    className="bg-campaign-lime text-campaign-ink hover:bg-campaign-highlight"
                    onClick={() => batch.mutate(pickedRows)}
                  >
                    Make {pickedRows.length} · {cost}{' '}
                    {cost === 1 ? 'credit' : 'credits'}
                  </Button>
                )}
                {!withinSlots && (
                  <p className="w-full text-xs">
                    Up to one video and three images can run at once. Unpick a
                    post or wait for the current jobs.
                  </p>
                )}
              </div>
            )}
          </div>
        </div>
      )}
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
