import { createFileRoute, redirect } from '@tanstack/react-router';
import { cn } from 'cn';
import { useEffect, useRef, useState } from 'react';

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
import { buttonVariants } from '@/components/ui/button';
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
import { htmlDesignOf, isDesignImageReply } from '@/lib/design-studio';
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
  const composer = useRef<HTMLDivElement>(null);
  const confirmedIdea = useRef(false);
  const { prompt, format, setPrompt, setFormat } = useDesignDraft();
  const [ideaToUse, setIdeaToUse] = useState<DesignIdea | null>(null);
  const [usedIdea, setUsedIdea] = useState('');
  const history = useCapabilityJobs(signedIn ? 'text_to_image@2' : null);
  const runs = history.data ?? [];
  const legacy =
    runs.find((run) => run.status === 'pending') ??
    runs.find((run) => run.status === 'done');

  useEffect(restoreSignInDraft, []);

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
    <WorkspaceFrame>
      <Reveal className="flex flex-col">
        <h1 className="mb-5 font-display text-[clamp(2.65rem,5.1vw,4.75rem)] leading-none font-light tracking-[-0.075em] sm:mb-7">
          Design studio
        </h1>
        <div ref={composer}>
          <AgentChat
            agent="conversational_agent@14"
            layout="page"
            chats="menu"
            title="Sightline design prompt"
            manage="/settings"
            placeholder="Describe one screen. Who’s it for, and what should they be able to do?"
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
              prepare: (text) => `Target viewport: ${format}.\n\n${text}`,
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
                <HtmlDesignCanvas key={chatId} {...state} />
              ),
            }}
          />
        </div>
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
      </Reveal>
      <div className="mt-8 sm:mt-12">
        <InspirationGallery onUse={useIdea} />
      </div>
      {legacy || history.isError ? (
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
    </WorkspaceFrame>
  );
}
