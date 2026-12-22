import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  createFileRoute,
  Link,
  Outlet,
  redirect,
  useMatch,
} from '@tanstack/react-router';
import { cn } from 'cn';
import { ArrowLeft, Globe, Smartphone } from 'lucide-react';
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';

import { AgentChat } from '@/components/agent-chat';
import { AuthFlow } from '@/components/auth-flow';
import { HtmlDesignCanvas } from '@/components/html-design-canvas';
import { PendingIcon } from '@/components/page-pending';
import { Reveal } from '@/components/reveal';
import { AccountButton } from '@/components/studio/account-button';
import { PrivateProjectLink } from '@/components/studio/private-project-link';
import { ConversationToggle } from '@/components/studio/conversation-panel';
import { PresentationsPage } from '@/components/studio/presentations-page';
import { CampaignsPage } from '@/components/studio/campaigns-page';
import { CalmHome } from '@/components/studio/calm-home';
import { ProjectShare } from '@/components/studio/project-share';
import { ProjectTitle } from '@/components/studio/project-title';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button, buttonVariants } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from '@/components/ui/toast';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useSightlineProjects } from '@/hooks/use-sightline-projects';
import { EditorShell } from '@/components/studio/editor-shell';
import { designVersions } from '@/lib/design-versions';
import { promptLimit } from '@/lib/design';
import { designIdeas, type DesignIdea } from '@/lib/design-ideas';
import {
  designChatId,
  designPageId,
  htmlDesignOf,
  isDesignImageReply,
  planFirst,
  withDesignTarget,
  type DesignElementTarget,
} from '@/lib/design-studio';
import { campaignsProduct, designs, presentations } from '@/lib/products';
import { errorMessage } from '@/lib/public-error';
import {
  lastStudioProductQuery,
  rememberStudioProduct,
} from '@/lib/studio-products.functions';
import { restoreSignInDraft, useDesignDraft } from '@/stores/design-draft';

export const Route = createFileRoute('/studio')({
  validateSearch: (
    search
  ): {
    product?: 'designs' | 'presentations' | 'campaigns';
  } =>
    search.product === designs.id ||
    search.product === presentations.id ||
    search.product === campaignsProduct.id
      ? { product: search.product }
      : {},
  beforeLoad: async ({ context, location, search }) => {
    if (!context.viewer)
      throw redirect({
        to: '/sign-in',
        search: { next: location.href },
        replace: true,
      });
    if (
      location.pathname.replace(/\/$/, '') === designs.to &&
      !search.product
    ) {
      const last = await context.queryClient.ensureQueryData(
        lastStudioProductQuery(context.viewer.id)
      );
      if (last && last !== designs.id)
        throw redirect({
          to: '/studio',
          search: { product: last },
          replace: true,
        });
    }
    if (location.pathname.replace(/\/$/, '') === presentations.to)
      throw redirect({
        to: '/studio',
        search: { product: presentations.id },
        replace: true,
      });
    if (location.pathname.replace(/\/$/, '') === campaignsProduct.to)
      throw redirect({
        to: '/studio',
        search: { product: campaignsProduct.id },
        replace: true,
      });
  },
  head: () => ({
    meta: [
      { title: 'Design studio | Unfold' },
      {
        name: 'description',
        content: 'Create, revise and export HTML interface designs in Unfold.',
      },
      { name: 'robots', content: 'noindex' },
    ],
  }),
  component: StudioPage,
});

const modes = [
  { value: 'design', label: 'Design' },
  { value: 'plan', label: 'Plan first' },
] as const;
type Mode = (typeof modes)[number]['value'];

const wideWorkspace = '(min-width: 1280px)';
function subscribeToWorkspaceWidth(notify: () => void) {
  const media = window.matchMedia(wideWorkspace);
  media.addEventListener('change', notify);
  return () => media.removeEventListener('change', notify);
}

function StudioPage() {
  const { viewer } = Route.useRouteContext();
  return viewer ? (
    <StudioProductPage key={viewer.id} viewerId={viewer.id} />
  ) : null;
}

function StudioProductPage({ viewerId }: { viewerId: string }) {
  const { product: selected } = Route.useSearch();
  const workspace = useMatch({
    from: '/studio/design/$designId',
    shouldThrow: false,
  });
  const deck = useMatch({
    from: '/studio/presentations/$presentationId',
    shouldThrow: false,
  });
  const campaign = useMatch({
    from: '/studio/campaigns/$campaignId',
    shouldThrow: false,
  });
  const product = campaign
    ? campaignsProduct
    : deck
      ? presentations
      : workspace
        ? designs
        : selected === presentations.id
          ? presentations
          : selected === campaignsProduct.id
            ? campaignsProduct
            : designs;
  const client = useQueryClient();
  const { mutate: remember } = useMutation({
    scope: { id: `studio-product:${viewerId}` },
    mutationFn: (data: typeof product.id) => rememberStudioProduct({ data }),
    onError: (error, attempted) => {
      const { queryKey } = lastStudioProductQuery(viewerId);
      if (client.getQueryData(queryKey) === attempted) {
        client.removeQueries({ queryKey, exact: true });
        toast.add({
          title: 'Couldn’t remember your Studio page',
          description: errorMessage(error),
          type: 'error',
        });
      }
    },
  });
  const ready = !workspace || workspace.status === 'success';
  useEffect(() => {
    if (!ready) return;
    const { queryKey } = lastStudioProductQuery(viewerId);
    if (client.getQueryData(queryKey) === product.id) return;
    client.setQueryData(queryKey, product.id);
    remember(product.id);
  }, [client, product.id, ready, remember, viewerId]);

  if (!ready) {
    if (workspace?.status !== 'pending') return <Outlet />;
    return (
      <main
        aria-busy="true"
        aria-label="Opening project"
        className="grid content-start gap-4 p-4"
      >
        <Skeleton className="h-10 w-full" />
        <Skeleton className="aspect-video w-full" />
      </main>
    );
  }
  if (campaign) {
    return (
      <div className="sight-studio w-full bg-background text-foreground">
        <Outlet />
      </div>
    );
  }
  if (deck) {
    return (
      <div className="sight-studio sight-workspace grid w-full grid-rows-[minmax(0,1fr)] bg-background text-foreground">
        <Outlet />
      </div>
    );
  }
  if (!workspace)
    return (
      <CalmHome
        product={product.id}
        viewerId={viewerId}
        design={<DesignWorkspace viewerId={viewerId} />}
        slides={<PresentationsPage viewerId={viewerId} embedded />}
        campaign={<CampaignsPage viewerId={viewerId} embedded />}
      />
    );
  return (
    <>
      <DesignWorkspace viewerId={viewerId} />
      <Outlet />
    </>
  );
}

function DesignWorkspace({ viewerId }: { viewerId: string }) {
  const navigate = Route.useNavigate();
  const match = useMatch({
    from: '/studio/design/$designId',
    shouldThrow: false,
  });
  const requestedChat =
    match?.status === 'success'
      ? (designChatId(match.params.designId) ?? undefined)
      : undefined;
  const workbench = Boolean(requestedChat);
  const projects = useSightlineProjects();
  const project = projects.data?.find(({ chat }) => chat === requestedChat);
  const { prompt, format, setPrompt, setFormat } = useDesignDraft();
  const [mode, setMode] = useState<Mode>('design');
  const [reopenFitRequest, requestReopenFit] = useState(0);
  const [ideaToUse, setIdeaToUse] = useState<DesignIdea | null>(null);
  const [conversation, setConversation] = useState<{
    chat: string;
    open: boolean;
  }>();
  const [target, setTarget] = useState<{
    chat: string;
    element: DesignElementTarget;
  } | null>(null);
  const [presentation, setPresentation] = useState<string | null>(null);
  const [dirtyChat, setDirtyChat] = useState<string | null>(null);
  const directDirty = Boolean(requestedChat && dirtyChat === requestedChat);
  const [available, setAvailable] = useState<{
    chat: string;
    hasDesign: boolean;
  }>();
  const composer = useRef<HTMLDivElement>(null);
  const [exportSlot, setExportSlot] = useState<HTMLDivElement | null>(null);
  const [replySlots, setReplySlots] = useState<
    Record<number, HTMLDivElement | null>
  >({});
  const registerReply = useCallback(
    (index: number, node: HTMLDivElement | null) => {
      setReplySlots((current) =>
        (current[index] ?? null) === node
          ? current
          : { ...current, [index]: node }
      );
    },
    []
  );
  const chatToggle = useRef<HTMLButtonElement>(null);
  const promptOpen =
    conversation?.chat === requestedChat ? conversation?.open : undefined;
  const wide = useSyncExternalStore(
    subscribeToWorkspaceWidth,
    () => window.matchMedia(wideWorkspace).matches,
    () => false
  );
  const conversationOpen = promptOpen ?? wide;
  const toggleConversation = useCallback(() => {
    if (!requestedChat) return;
    setConversation((current) => ({
      chat: requestedChat,
      open: !(current?.chat === requestedChat ? current.open : wide),
    }));
  }, [requestedChat, wide]);
  const canPresent =
    !directDirty &&
    available?.chat === requestedChat &&
    available?.hasDesign === true;
  const prototype = Boolean(requestedChat && presentation === requestedChat);

  useEffect(restoreSignInDraft, []);

  function focusPrompt() {
    const textarea = composer.current?.querySelector('textarea');
    textarea?.focus({ preventScroll: true });
  }

  function showPrompt(chat: string) {
    setConversation({ chat, open: true });
    requestAnimationFrame(focusPrompt);
  }

  function openChat(chat: string) {
    const id = designPageId(chat);
    if (!id) return;
    if (requestedChat === chat) {
      requestReopenFit((value) => value + 1);
      return;
    }
    setTarget(null);
    setPrompt('');
    void navigate({ to: '/studio/design/$designId', params: { designId: id } });
  }

  function startProject() {
    setTarget(null);
    setPrompt('');
    setMode('design');
    if (workbench)
      void navigate({ to: designs.to, search: { product: designs.id } }).then(
        () => requestAnimationFrame(focusPrompt)
      );
    else focusPrompt();
  }

  function applyIdea(idea: DesignIdea) {
    setPrompt(idea.prompt);
    setFormat(idea.format);
    setIdeaToUse(null);
    requestAnimationFrame(focusPrompt);
  }

  function chooseIdea(idea: DesignIdea) {
    if (prompt.trim() && prompt !== idea.prompt) setIdeaToUse(idea);
    else applyIdea(idea);
  }

  useEffect(() => {
    const toggle = (event: KeyboardEvent) => {
      const element = event.target;
      if (
        element instanceof Element &&
        element.closest(
          'input,textarea,[contenteditable], [role="dialog"], [role="menu"]'
        )
      )
        return;
      if (document.querySelector('[aria-modal="true"][data-open]')) return;
      if (!requestedChat || event.metaKey || event.ctrlKey || event.altKey)
        return;
      if (event.key.toLowerCase() === 'h') {
        event.preventDefault();
        if (event.repeat) return;
        if (
          element instanceof Element &&
          element.closest('.sight-workbench-chat')
        )
          chatToggle.current?.focus({ preventScroll: true });
        toggleConversation();
      }
      if (event.key.toLowerCase() === 'v' && canPresent) {
        event.preventDefault();
        setPresentation(requestedChat);
      }
      if (event.key === 'Escape') {
        setPresentation(null);
        setTarget(null);
      }
    };
    document.addEventListener('keydown', toggle);
    return () => document.removeEventListener('keydown', toggle);
  }, [requestedChat, toggleConversation, canPresent]);

  const account = (
    <AccountButton
      settingsTo="/settings"
      signInTo="/sign-in"
      accounts={<Link to="/settings" hash="connected-accounts" />}
    />
  );
  const header = requestedChat ? (
    <>
      <div className="flex min-w-0 items-center gap-1 sm:gap-2">
        <Link
          to={designs.to}
          search={{ product: designs.id }}
          aria-label="Back to projects"
          title="Back to projects"
          onClick={() => {
            setTarget(null);
            setPrompt('');
          }}
          className={cn(
            buttonVariants({ variant: 'ghost', size: 'icon-sm' }),
            'shrink-0 text-muted-foreground'
          )}
        >
          <PendingIcon to={designs.to}>
            <ArrowLeft />
          </PendingIcon>
        </Link>
        <ConversationToggle
          ref={chatToggle}
          open={conversationOpen}
          controls="design-conversation"
          shortcut="H"
          onClick={toggleConversation}
        />
        {project ? (
          <ProjectTitle
            key={project.chat}
            chat={requestedChat}
            title={project.title}
            viewerId={viewerId}
          />
        ) : (
          <h1 className="truncate text-sm font-medium">Untitled project</h1>
        )}
      </div>
      <div className="flex min-w-0 items-center justify-end gap-1 sm:gap-2">
        {viewerId && match && (project?.cover || canPresent) ? (
          <ProjectShare
            key={requestedChat}
            chat={requestedChat}
            id={match.params.designId}
            viewerId={viewerId}
          />
        ) : project && designPageId(project.chat) ? (
          <PrivateProjectLink id={designPageId(project.chat)!} />
        ) : null}
        <div ref={setExportSlot} className="flex items-center" />
        <div className="sight-avatar-only">{account}</div>
      </div>
    </>
  ) : null;
  const content = (
    <>
      {!workbench && (
        <div className="sight-home-intro mx-auto w-full max-w-[72rem] text-center">
          <Reveal>
            <h1 className="calm-heading">What are you making?</h1>
          </Reveal>
        </div>
      )}
      <div
        ref={composer}
        className={cn(
          'sight-prompt-root',
          workbench
            ? 'flex min-h-0 flex-1 flex-col'
            : 'mx-auto w-full max-w-[46rem]'
        )}
      >
        <AgentChat
          agent="conversational_agent@14"
          layout="page"
          chats="menu"
          title="Unfold design prompt"
          manage="/settings"
          placeholder={
            workbench
              ? 'Describe a change or ask a follow-up…'
              : 'A website for a surf school'
          }
          signIn={(flow) => (
            <AuthFlow
              {...flow}
              align="center"
              entry="full"
              google="first"
              labels="hidden"
              title="Sign in to Unfold"
              signUpTitle="Join Unfold"
              description="Design a screen in HTML and return to your conversations."
            />
          )}
          aiNote="AI can make mistakes. Review designs before using them."
          studio={{
            dashboard: true,
            draft: prompt,
            setDraft: setPrompt,
            maxLength: promptLimit,
            requestedChat,
            workbench,
            promptOpen,
            conversationOpen,
            sendBlocked: directDirty,
            targetLabel:
              target?.chat === requestedChat
                ? target?.element.label
                : undefined,
            clearTarget: () => setTarget(null),
            onOpenChat: openChat,
            onNewChat: startProject,
            onSubmitChat: (chat) => {
              setConversation({ chat, open: true });
              if (workbench) return;
              const id = designPageId(chat);
              if (id) {
                void navigate({
                  to: '/studio/design/$designId',
                  params: { designId: id },
                });
              }
            },
            prepare: (text, chat) => {
              let message = `Target viewport: ${format}.\n\n${mode === 'plan' ? planFirst : ''}${text}`;
              if (target?.chat === chat) {
                message = withDesignTarget(message, target.element);
                setTarget(null);
              }
              return message;
            },
            options: workbench ? null : (
              <>
                <div
                  className="flex items-center gap-0.5 rounded-full border bg-background p-0.5"
                  role="group"
                  aria-label="Design target"
                >
                  <Button
                    type="button"
                    size="xl"
                    variant={format === 'mobile' ? 'secondary' : 'ghost'}
                    aria-pressed={format === 'mobile'}
                    onClick={() => setFormat('mobile')}
                  >
                    <Smartphone data-icon="inline-start" /> App
                  </Button>
                  <Button
                    type="button"
                    size="xl"
                    variant={format === 'desktop' ? 'secondary' : 'ghost'}
                    aria-pressed={format === 'desktop'}
                    onClick={() => setFormat('desktop')}
                  >
                    <Globe data-icon="inline-start" /> Website
                  </Button>
                </div>
                <Select
                  items={modes}
                  value={mode}
                  onValueChange={(next) => {
                    if (next) setMode(next);
                  }}
                >
                  <SelectTrigger size="sm" aria-label="Prompt mode">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {modes.map((item) => (
                      <SelectItem key={item.value} value={item.value}>
                        {item.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </>
            ),
            optionSummary: [
              format === 'mobile' ? 'App' : '',
              mode === 'plan' ? 'Plan first' : '',
            ]
              .filter(Boolean)
              .join(' · '),
            replySlot: workbench ? registerReply : undefined,
            assistantStatus: (message, writing, index, messages) => {
              if (
                message.role !== 'assistant' ||
                message.stopped ||
                message.failed
              )
                return null;
              const imageReply = isDesignImageReply(message.content);
              if (imageReply && writing) return 'Placing images…';
              if (writing && /(?:^|\n)\s*```html\b/i.test(message.content))
                return 'Writing HTML…';
              if (!writing && (imageReply || htmlDesignOf(message.content))) {
                const summary = message.content
                  .split(/^[ \t]*```[^\n]*$/m)
                  .filter((_, block) => block % 2 === 0)
                  .join('\n')
                  .match(/^[ \t]*Summary:[ \t]*(.+)$/im)?.[1]
                  ?.trim();
                const number = designVersions(
                  messages.slice(0, index + 1),
                  []
                ).length;
                return (
                  summary?.split(/\s+/).slice(0, 20).join(' ') ||
                  `Version ${number || 1} is ready.`
                );
              }
              if (!writing && /(?:^|\n)\s*```html\b/i.test(message.content))
                return 'This reply didn’t include a complete design. Ask for the full HTML again.';
              return null;
            },
            canvas: ({ chatId, ...state }) => (
              <HtmlDesignCanvas
                key={chatId}
                {...state}
                chatId={chatId}
                exportSlot={exportSlot}
                replySlots={replySlots}
                workbench={workbench}
                reopenFitRequest={reopenFitRequest}
                target={target?.chat === chatId ? target.element : null}
                onTarget={(element) => {
                  setTarget(element ? { chat: chatId, element } : null);
                  if (element) showPrompt(chatId);
                }}
                onCanvasState={(chat, hasDesign, loading) => {
                  if (!loading)
                    setAvailable((last) =>
                      last?.chat === chat && last.hasDesign === hasDesign
                        ? last
                        : { chat, hasDesign }
                    );
                }}
                openId={null}
                prototype={prototype}
                onClosePrototype={() => setPresentation(null)}
                onDirectDirty={(dirty) => setDirtyChat(dirty ? chatId : null)}
                title={project?.title ?? 'Design'}
                format={format}
                onOpenPrototype={() => setPresentation(chatId)}
                onFramePrompt={(text) => {
                  if (!prompt.trim()) setPrompt(text);
                  showPrompt(chatId);
                }}
                onEditPrompt={() => {
                  if (conversationOpen) focusPrompt();
                }}
              />
            ),
          }}
        />
      </div>
      {!workbench ? (
        <>
          <Reveal
            delay={120}
            className="sight-suggestions mx-auto flex max-w-[46rem] flex-wrap items-center justify-center gap-2"
          >
            {designIdeas.slice(0, 3).map((idea) => (
              <Button
                key={idea.title}
                variant="ghost"
                size="xl"
                className="text-muted-foreground"
                onClick={() => chooseIdea(idea)}
              >
                {idea.title}
              </Button>
            ))}
          </Reveal>
        </>
      ) : null}
      <AlertDialog
        open={ideaToUse !== null}
        onOpenChange={(open) => {
          if (!open) setIdeaToUse(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Replace your current prompt?</AlertDialogTitle>
            <AlertDialogDescription>
              The selected idea will replace the text in your prompt.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep my draft</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (ideaToUse) applyIdea(ideaToUse);
              }}
            >
              Use idea
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
  return workbench ? (
    <div className="sight-studio sight-workspace min-w-0">
      <EditorShell header={header} className="sight-workspace-main">
        {content}
      </EditorShell>
    </div>
  ) : (
    <div className="calm-launcher relative min-w-0">{content}</div>
  );
}
