import {
  createFileRoute,
  Link,
  Outlet,
  redirect,
  useMatch,
} from '@tanstack/react-router';
import { cn } from 'cn';
import {
  ArrowLeft,
  CircleHelp,
  Globe,
  PanelLeft,
  PanelLeftClose,
  Play,
  Plus,
  Search,
  Smartphone,
} from 'lucide-react';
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
import { Logo } from '@/components/logo';
import { ModeToggle } from '@/components/mode-toggle';
import { PendingIcon } from '@/components/page-pending';
import { PrivacyChoices } from '@/components/privacy-choices';
import { Reveal } from '@/components/reveal';
import { AccountButton } from '@/components/studio/account-button';
import { PrivateProjectLink } from '@/components/studio/private-project-link';
import { CreditGuide } from '@/components/studio/credit-guide';
import { InspirationGallery } from '@/components/studio/inspiration-gallery';
import { ProjectShare } from '@/components/studio/project-share';
import { ProjectAnalytics } from '@/components/studio/project-analytics';
import { ProjectPublish } from '@/components/studio/project-publish';
import { ProjectTitle } from '@/components/studio/project-title';
import {
  ProjectLinks,
  ProjectSearch,
  RecentProjects,
} from '@/components/studio/sightline-projects';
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
import {
  Popover,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger,
} from '@/components/ui/popover';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useSightlineProjects } from '@/hooks/use-sightline-projects';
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
import { restoreSignInDraft, useDesignDraft } from '@/stores/design-draft';

export const Route = createFileRoute('/studio')({
  beforeLoad: ({ context, location }) => {
    if (!context.viewer)
      throw redirect({
        to: '/sign-in',
        search: { next: location.href },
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
  return <DesignWorkspace key={viewer?.id ?? 'guest'} viewerId={viewer?.id} />;
}

function DesignWorkspace({ viewerId }: { viewerId?: string }) {
  const navigate = Route.useNavigate();
  const match = useMatch({
    from: '/studio/design/$designId',
    shouldThrow: false,
  });
  const requestedChat = match
    ? (designChatId(match.params.designId) ?? undefined)
    : undefined;
  const workbench = Boolean(requestedChat);
  const projects = useSightlineProjects();
  const project = projects.data?.find(({ chat }) => chat === requestedChat);
  const { prompt, format, setPrompt, setFormat } = useDesignDraft();
  const [sidebar, setSidebar] = useState(true);
  const [drawer, setDrawer] = useState(false);
  const [filter, setFilter] = useState('');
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
  const chatToggle = useRef<HTMLButtonElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const mobileSearch = useRef<HTMLInputElement>(null);
  const promptOpen =
    conversation?.chat === requestedChat ? conversation?.open : undefined;
  const wide = useSyncExternalStore(
    subscribeToWorkspaceWidth,
    () => window.matchMedia(wideWorkspace).matches,
    () => false
  );
  const conversationOpen = promptOpen ?? wide;
  const chatToggleLabel = conversationOpen ? 'Collapse chat' : 'Expand chat';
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
    setDrawer(false);
    setTarget(null);
    setPrompt('');
    void navigate({ to: '/studio/design/$designId', params: { designId: id } });
  }

  function startProject() {
    setDrawer(false);
    setTarget(null);
    setPrompt('');
    setMode('design');
    if (workbench) void navigate({ to: '/studio' });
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
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        if (workbench) return;
        event.preventDefault();
        if (window.matchMedia('(width < 768px)').matches) {
          setDrawer(true);
          requestAnimationFrame(() => mobileSearch.current?.focus());
        } else {
          setSidebar(true);
          requestAnimationFrame(() => search.current?.focus());
        }
        return;
      }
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
  }, [requestedChat, workbench, toggleConversation, canPresent]);

  const account = (
    <AccountButton
      settingsTo="/settings"
      signInTo="/sign-in"
      accounts={<Link to="/settings" hash="connected-accounts" />}
    />
  );
  const home = (
    <Link
      to="/"
      aria-label="Unfold home"
      className="sight-brand inline-flex min-h-8 min-w-0 items-center rounded-md focus-visible:outline-2 focus-visible:outline-ring"
    >
      <PendingIcon to="/">
        <Logo />
      </PendingIcon>
    </Link>
  );
  const launch = (
    <Button
      variant="secondary"
      size="default"
      className="sight-new w-full justify-start"
      onClick={startProject}
      title="New project"
      aria-label="New project"
    >
      <Plus data-icon="inline-start" />
      <span>New project</span>
    </Button>
  );

  return (
    <div
      className={cn(
        'sight-studio bg-background text-foreground',
        workbench ? 'sight-workspace' : 'sight-dashboard'
      )}
      data-rail={sidebar ? 'expanded' : 'collapsed'}
    >
      {!workbench ? (
        <>
          <aside className="sight-sidebar hidden min-h-0 flex-col gap-3 border-r bg-card px-3 py-4 md:flex">
            <div className="sight-sidebar-top flex items-center justify-between gap-2">
              {home}
              <Button
                size="icon-sm"
                variant="ghost"
                className="shrink-0 text-muted-foreground"
                aria-expanded={sidebar}
                aria-label={sidebar ? 'Collapse sidebar' : 'Expand sidebar'}
                onClick={() => setSidebar(!sidebar)}
                title={sidebar ? 'Collapse sidebar' : 'Expand sidebar'}
              >
                <PanelLeft />
              </Button>
            </div>
            {launch}
            <div className="sight-side-search">
              <ProjectSearch
                input={search}
                filter={filter}
                onFilter={setFilter}
              />
            </div>
            {!sidebar ? (
              <Button
                variant="ghost"
                size="icon"
                aria-label="Search projects"
                title="Search projects (Ctrl/⌘ K)"
                onClick={() => {
                  setSidebar(true);
                  requestAnimationFrame(() => search.current?.focus());
                }}
              >
                <Search />
              </Button>
            ) : (
              <ProjectLinks
                projects={projects}
                filter={filter}
                onOpen={() => setPrompt('')}
              />
            )}
            <div className="sight-side-account mt-auto flex flex-col gap-2 border-t pt-3">
              {account}
              <PrivacyChoices className="sight-side-privacy px-2 text-xs text-muted-foreground hover:underline" />
            </div>
          </aside>
          <header className="sight-mobile-header h-13 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2 border-b bg-card px-3">
            <Popover open={drawer} onOpenChange={setDrawer}>
              <PopoverTrigger
                render={
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    aria-label="Project navigation"
                    className="justify-self-start"
                  />
                }
              >
                <PanelLeft />
              </PopoverTrigger>
              <PopoverContent align="start" className="w-64 gap-2">
                <PopoverTitle className="sr-only">
                  Project navigation
                </PopoverTitle>
                {launch}
                <ProjectSearch
                  input={mobileSearch}
                  filter={filter}
                  onFilter={setFilter}
                />
                <ProjectLinks
                  projects={projects}
                  filter={filter}
                  onOpen={() => {
                    setPrompt('');
                    setDrawer(false);
                  }}
                />
                <PrivacyChoices className="px-2 text-xs text-muted-foreground hover:underline" />
              </PopoverContent>
            </Popover>
            <div className="flex min-w-0 items-center justify-center">
              {home}
            </div>
            <div className="flex items-center gap-1 justify-self-end">
              <CreditGuide />
              <ModeToggle />
              <div className="sight-avatar-only">{account}</div>
            </div>
          </header>
        </>
      ) : null}
      <main
        className={cn(
          'min-w-0',
          workbench
            ? 'sight-workspace-main flex min-h-0 flex-col'
            : 'sight-dash-main relative'
        )}
      >
        {workbench && requestedChat ? (
          <header className="sight-workspace-bar relative z-45 grid shrink-0 items-center gap-2 border-b bg-card px-2 sm:px-4">
            <div className="flex min-w-0 items-center gap-1 sm:gap-2">
              <Link
                to="/studio"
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
                <PendingIcon to="/studio">
                  <ArrowLeft />
                </PendingIcon>
              </Link>
              <Button
                ref={chatToggle}
                variant="outline"
                size="sm"
                aria-label={chatToggleLabel}
                aria-controls="design-conversation"
                aria-expanded={conversationOpen}
                aria-keyshortcuts="H"
                title={`${chatToggleLabel} (H)`}
                onClick={toggleConversation}
              >
                {conversationOpen ? (
                  <PanelLeftClose aria-hidden="true" />
                ) : (
                  <PanelLeft aria-hidden="true" />
                )}
              </Button>
              {project ? (
                <ProjectTitle
                  key={project.chat}
                  chat={requestedChat}
                  title={project.title}
                  viewerId={viewerId}
                />
              ) : (
                <h1 className="truncate text-sm font-medium">
                  Untitled project
                </h1>
              )}
            </div>
            <div
              className="sight-view-switch flex items-center gap-0.5 rounded-lg border bg-background p-0.5"
              role="group"
              aria-label="Workspace mode"
            >
              <Button
                size="sm"
                variant="secondary"
                aria-pressed={!prototype}
                onClick={() => setPresentation(null)}
              >
                Design
              </Button>
              <Button
                size="sm"
                variant="ghost"
                aria-pressed={prototype}
                disabled={!canPresent}
                onClick={() => setPresentation(requestedChat)}
              >
                Prototype
              </Button>
            </div>
            <div className="flex min-w-0 items-center justify-end gap-1 sm:gap-2">
              <CreditGuide />
              <Button
                size="icon-sm"
                variant="ghost"
                className="md:hidden"
                aria-label="Open prototype"
                disabled={!canPresent}
                onClick={() => setPresentation(requestedChat)}
              >
                <Play />
              </Button>
              <ModeToggle />
              {viewerId && match && (project?.cover || canPresent) ? (
                <>
                  <ProjectShare
                    key={requestedChat}
                    chat={requestedChat}
                    id={match.params.designId}
                    viewerId={viewerId}
                  />
                  <ProjectAnalytics
                    key={`analytics-${requestedChat}`}
                    chat={requestedChat}
                    viewerId={viewerId}
                  />
                  <ProjectPublish
                    key={`publish-${requestedChat}`}
                    chat={requestedChat}
                    title={project?.title || 'Untitled project'}
                    viewerId={viewerId}
                    dirty={directDirty}
                  />
                </>
              ) : project && designPageId(project.chat) ? (
                <PrivateProjectLink id={designPageId(project.chat)!} />
              ) : null}
              <Popover>
                <PopoverTrigger
                  render={
                    <Button
                      size="icon-sm"
                      variant="ghost"
                      aria-label="Keyboard shortcuts"
                      className="max-sm:hidden"
                    />
                  }
                >
                  <CircleHelp />
                </PopoverTrigger>
                <PopoverContent align="end" className="w-60 gap-2 text-sm">
                  <PopoverTitle>Keyboard shortcuts</PopoverTitle>
                  <p>Enter · Send prompt</p>
                  <p>Shift + Enter · New line</p>
                  <p>Ctrl / ⌘ + V · Paste an image</p>
                  <p>Shift + 1 · Fit canvas</p>
                  <p>V · Open prototype</p>
                  <p>H · Toggle chat</p>
                  <p>Esc · Close preview or clear target</p>
                  <PrivacyChoices className="text-xs text-muted-foreground hover:underline" />
                </PopoverContent>
              </Popover>
              <div className="sight-avatar-only">{account}</div>
            </div>
          </header>
        ) : (
          <>
            <div className="absolute top-3 right-4 z-10 hidden items-center gap-2 md:flex">
              <CreditGuide />
              <ModeToggle />
            </div>
            <div className="sight-home-intro relative isolate mx-auto w-full max-w-[72rem] text-center">
              <div className="sight-particle-wave" aria-hidden="true" />
              <Reveal>
                <h1 className="font-display text-[clamp(2.25rem,5.2vw,3rem)] leading-[1.06] font-light tracking-[-0.06em] text-balance">
                  What are you designing?
                </h1>
              </Reveal>
            </div>
          </>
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
                : 'Describe the screen you want to build…'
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
              options: (
                <>
                  <div
                    className="flex items-center gap-0.5 rounded-full border bg-background p-0.5"
                    role="group"
                    aria-label="Design target"
                  >
                    <Button
                      type="button"
                      size="sm"
                      variant={format === 'mobile' ? 'secondary' : 'ghost'}
                      aria-pressed={format === 'mobile'}
                      onClick={() => setFormat('mobile')}
                    >
                      <Smartphone data-icon="inline-start" /> App
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant={format === 'desktop' ? 'secondary' : 'ghost'}
                      aria-pressed={format === 'desktop'}
                      onClick={() => setFormat('desktop')}
                    >
                      <Globe data-icon="inline-start" /> Web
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
              assistantStatus: (message, writing) => {
                if (
                  message.role !== 'assistant' ||
                  message.stopped ||
                  message.failed
                )
                  return null;
                if (isDesignImageReply(message.content))
                  return writing ? 'Placing images…' : 'Image update ready.';
                if (writing && /(?:^|\n)\s*```html\b/i.test(message.content))
                  return 'Writing HTML…';
                if (!writing && htmlDesignOf(message.content))
                  return 'Design ready on the canvas.';
                if (!writing && /(?:^|\n)\s*```html\b/i.test(message.content))
                  return 'This reply didn’t include a complete design. Ask for the full HTML again.';
                return null;
              },
              canvas: ({ chatId, ...state }) => (
                <HtmlDesignCanvas
                  key={chatId}
                  {...state}
                  chatId={chatId}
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
              {designIdeas.slice(0, 4).map((idea) => (
                <Button
                  key={idea.title}
                  variant="outline"
                  size="sm"
                  className="bg-card text-muted-foreground"
                  onClick={() => chooseIdea(idea)}
                >
                  {idea.title}
                </Button>
              ))}
            </Reveal>
            <Reveal delay={190} className="sight-library">
              <RecentProjects
                projects={projects}
                filter={filter}
                onNew={focusPrompt}
              />
              <details className="mx-auto mt-7 w-full max-w-[72rem] border-t pt-3 text-sm">
                <summary className="cursor-pointer text-muted-foreground hover:text-foreground">
                  Browse more inspiration
                </summary>
                <div className="mt-4">
                  <InspirationGallery onUse={chooseIdea} />
                </div>
              </details>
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
        <Outlet />
      </main>
    </div>
  );
}
