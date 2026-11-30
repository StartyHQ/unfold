import {
  createFileRoute,
  Link,
  Outlet,
  redirect,
  useMatch,
} from '@tanstack/react-router';
import { cn } from 'cn';
import { ArrowLeft, ChevronRight } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';

import { AgentChat } from '@/components/agent-chat';
import { AuthFlow } from '@/components/auth-flow';
import { DesignCanvas } from '@/components/design-canvas';
import { HtmlDesignCanvas } from '@/components/html-design-canvas';
import { Reveal } from '@/components/reveal';
import { InspirationGallery } from '@/components/studio/inspiration-gallery';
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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { WorkspaceFrame } from '@/components/workspace-frame';
import { useCapabilityJobs } from '@/hooks/use-capability-jobs';
import { formats, promptLimit } from '@/lib/design';
import type { DesignIdea } from '@/lib/design-ideas';
import {
  designChatId,
  designPageId,
  htmlDesignOf,
  isDesignImageReply,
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
      { title: 'Design studio | Sightline' },
      {
        name: 'description',
        content:
          'Generate, preview and download an HTML design for one desktop or mobile interface in your Sightline studio.',
      },
      { name: 'robots', content: 'noindex' },
    ],
  }),
  component: DesignStudio,
});

function DesignStudio() {
  const { viewer } = Route.useRouteContext();
  return (
    <DesignWorkspace key={viewer?.id ?? 'guest'} signedIn={Boolean(viewer)} />
  );
}

function DesignWorkspace({ signedIn }: { signedIn: boolean }) {
  const navigate = Route.useNavigate();
  const match = useMatch({
    from: '/studio/design/$designId',
    shouldThrow: false,
  });
  const designId = match?.params.designId;
  const requestedChat = designId
    ? (designChatId(designId) ?? undefined)
    : undefined;
  const workbench = Boolean(requestedChat);
  const lastOpened = useRef<string | null>(null);
  const seenRoute = useRef<string | undefined>(undefined);
  const [currentDesign, setCurrentDesign] = useState<string | null>(null);
  const [promptPanel, setPromptPanel] = useState<{
    chat: string;
    open: boolean;
  } | null>(null);
  const promptOpen =
    promptPanel?.chat === requestedChat ? promptPanel?.open : undefined;
  const [target, setTarget] = useState<{
    chatId: string;
    element: DesignElementTarget;
  } | null>(null);
  const composer = useRef<HTMLDivElement>(null);
  const confirmedIdea = useRef(false);
  const { prompt, format, setPrompt, setFormat } = useDesignDraft();
  const [ideaToUse, setIdeaToUse] = useState<DesignIdea | null>(null);
  const [usedIdea, setUsedIdea] = useState('');
  const history = useCapabilityJobs(
    signedIn && !workbench ? 'text_to_image@2' : null
  );
  const runs = history.data ?? [];
  const legacy =
    runs.find((run) => run.status === 'pending') ??
    runs.find((run) => run.status === 'done');

  useEffect(restoreSignInDraft, []);

  const onCanvasState = useCallback(
    (chatId: string, hasDesign: boolean, loading: boolean) => {
      const pageId = hasDesign ? designPageId(chatId) : null;
      if (!requestedChat) seenRoute.current = undefined;
      if (requestedChat === chatId) seenRoute.current = chatId;
      if (loading) return;
      // A fresh URL is authoritative until the chat has switched to it. After
      // that, History and New chat drive the URL without remounting the thread.
      if (
        requestedChat &&
        requestedChat !== chatId &&
        seenRoute.current !== requestedChat
      )
        return;
      setCurrentDesign(pageId);
      if (requestedChat === chatId) {
        lastOpened.current = chatId;
      } else if (pageId && lastOpened.current !== chatId) {
        lastOpened.current = chatId;
        void navigate({
          to: '/studio/design/$designId',
          params: { designId: pageId },
          replace: Boolean(requestedChat),
        });
      } else if (requestedChat && !pageId) {
        lastOpened.current = null;
        void navigate({ to: '/studio', replace: true });
      }
    },
    [navigate, requestedChat]
  );

  function applyIdea(idea: DesignIdea) {
    setPrompt(idea.prompt);
    setFormat(idea.format);
    setUsedIdea(idea.title);
  }

  function focusPrompt() {
    const promptElement = composer.current?.querySelector('textarea');
    promptElement?.scrollIntoView({ block: 'nearest' });
    return promptElement;
  }

  function useIdea(idea: DesignIdea) {
    if (prompt.trim() && prompt !== idea.prompt) {
      confirmedIdea.current = false;
      setIdeaToUse(idea);
      return;
    }
    applyIdea(idea);
    focusPrompt()?.focus();
  }

  return (
    <WorkspaceFrame workbench={workbench}>
      <Reveal className={cn('flex flex-col', workbench && 'min-h-0 flex-1')}>
        {workbench ? (
          <div className="flex min-h-10 shrink-0 items-center gap-2 px-3 sm:px-5">
            {[false, true].map((desktop) => {
              const open = promptOpen ?? desktop;
              const label = open ? 'Hide conversation' : 'Show conversation';
              return (
                <Button
                  key={String(desktop)}
                  size="icon-sm"
                  variant="ghost"
                  className={cn(
                    'items-center',
                    desktop ? 'hidden lg:inline-flex' : 'lg:hidden'
                  )}
                  aria-label={label}
                  title={label}
                  aria-expanded={open}
                  aria-controls="design-conversation"
                  onClick={() => {
                    if (requestedChat)
                      setPromptPanel({ chat: requestedChat, open: !open });
                  }}
                >
                  <ChevronRight
                    aria-hidden="true"
                    className={cn(open && 'rotate-180')}
                  />
                </Button>
              );
            })}
            <Link
              to="/studio"
              onClick={() => setTarget(null)}
              className={buttonVariants({ variant: 'ghost', size: 'sm' })}
            >
              <ArrowLeft data-icon="inline-start" />
              Studio
            </Link>
            <h1 className="text-sm font-medium">Design workspace</h1>
          </div>
        ) : (
          <h1 className="mb-5 font-display text-[clamp(2.65rem,5.1vw,4.75rem)] leading-none font-light tracking-[-0.075em] sm:mb-7">
            Design studio
          </h1>
        )}
        <div
          key="prompt"
          ref={composer}
          className={cn(workbench && 'flex min-h-0 flex-1 flex-col')}
        >
          <AgentChat
            agent="conversational_agent@14"
            layout="page"
            chats="menu"
            title="Sightline design prompt"
            manage="/settings"
            placeholder={
              workbench
                ? 'Describe what you want to change…'
                : 'Describe one screen. Who’s it for, and what should they be able to do?'
            }
            signIn={(flow) => (
              <AuthFlow
                {...flow}
                align="center"
                entry="full"
                google="first"
                labels="hidden"
                title="Sign in to Sightline"
                signUpTitle="Join Sightline"
                description="Design a screen in HTML and return to your conversations."
              />
            )}
            aiNote="AI can ask a follow-up and generate a photo or illustration for your design. Review the result before using it."
            studio={{
              draft: prompt,
              setDraft: (text) => {
                setPrompt(text);
                setUsedIdea('');
              },
              maxLength: promptLimit,
              requestedChat,
              workbench,
              promptOpen,
              targetLabel:
                workbench && target?.chatId === requestedChat
                  ? target?.element.label
                  : undefined,
              clearTarget: () => setTarget(null),
              onOpenChat: (chatId) => {
                setTarget(null);
                if (chatId === requestedChat) return;
                if (
                  !workbench &&
                  currentDesign &&
                  designPageId(chatId) === currentDesign
                )
                  void navigate({
                    to: '/studio/design/$designId',
                    params: { designId: currentDesign },
                  });
                else lastOpened.current = null;
              },
              prepare: (text, chatId) => {
                if (workbench && target && target.chatId === chatId) {
                  setTarget(null);
                  return withDesignTarget(text, target.element);
                }
                return `Target viewport: ${format}.\n\n${text}`;
              },
              options: (
                <Select
                  items={formats}
                  value={format}
                  onValueChange={(value) => value && setFormat(value)}
                >
                  <SelectTrigger aria-label="Design format">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {formats.map(({ value, label }) => (
                      <SelectItem key={value} value={value}>
                        {label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ),
              assistantStatus: (message, writing) => {
                if (
                  message.role !== 'assistant' ||
                  message.stopped ||
                  message.failed
                )
                  return null;
                if (isDesignImageReply(message.content))
                  return writing
                    ? 'Placing images in your design…'
                    : 'See the image update in the canvas.';
                if (writing && /(?:^|\n)\s*```html\b/i.test(message.content))
                  return 'Writing HTML…';
                if (!writing && htmlDesignOf(message.content))
                  return 'See your HTML design in the canvas.';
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
                  target={target?.chatId === chatId ? target.element : null}
                  onTarget={(element) => {
                    setTarget(element ? { chatId, element } : null);
                    if (
                      element &&
                      requestedChat === chatId &&
                      window.matchMedia('(width < 64rem)').matches
                    )
                      setPromptPanel({ chat: chatId, open: true });
                  }}
                  onCanvasState={onCanvasState}
                  openId={!workbench ? currentDesign : null}
                />
              ),
            }}
          />
        </div>
        {!workbench ? (
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <a
              href="#inspiration-gallery"
              className={cn(
                buttonVariants({ variant: 'outline', size: 'lg' }),
                'bg-card'
              )}
            >
              Browse inspiration
            </a>
            <p role="status" className="text-sm text-muted-foreground">
              {usedIdea ? `Idea loaded: ${usedIdea}` : ''}
            </p>
          </div>
        ) : null}
      </Reveal>
      {!workbench ? (
        <div className="mt-8 sm:mt-12">
          <InspirationGallery onUse={useIdea} />
        </div>
      ) : null}
      {!workbench && (legacy || history.isError) ? (
        <div className="mt-8 max-w-2xl sm:mt-12">
          <DesignCanvas
            current={legacy}
            currentId={legacy?.jobId}
            runs={runs}
            running={legacy?.status === 'pending'}
            checking={false}
            problem={history.isError}
            refreshing={history.isFetching}
            refresh={() => {
              void history.refetch();
            }}
          />
        </div>
      ) : null}
      <AlertDialog
        open={ideaToUse !== null}
        onOpenChange={(open) => {
          if (!open) setIdeaToUse(null);
        }}
      >
        <AlertDialogContent
          finalFocus={() =>
            confirmedIdea.current ? (focusPrompt() ?? true) : true
          }
        >
          <AlertDialogHeader>
            <AlertDialogTitle>Replace your current prompt?</AlertDialogTitle>
            <AlertDialogDescription>
              {ideaToUse
                ? `“${ideaToUse.title}” will replace the text in your prompt.`
                : 'The selected idea will replace the text in your prompt.'}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep my draft</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (!ideaToUse) return;
                confirmedIdea.current = true;
                applyIdea(ideaToUse);
                setIdeaToUse(null);
              }}
            >
              Use idea
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <Outlet />
    </WorkspaceFrame>
  );
}
