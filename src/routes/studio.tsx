import { useMutation } from '@tanstack/react-query';
import { createFileRoute, redirect, useNavigate } from '@tanstack/react-router';
import { cn } from 'cn';
import { ChevronDown } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { z } from 'zod';

import { AgentChat } from '@/components/agent-chat';
import { AuthFlow } from '@/components/auth-flow';
import { DesignCanvas } from '@/components/design-canvas';
import { Reveal } from '@/components/reveal';
import { InspirationGallery } from '@/components/studio/inspiration-gallery';
import { PromptComposer } from '@/components/studio/prompt-composer';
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
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { WorkspaceFrame } from '@/components/workspace-frame';
import { useCapabilityJob } from '@/hooks/use-capability-job';
import { useCapabilityJobs } from '@/hooks/use-capability-jobs';
import type { DesignIdea } from '@/lib/design-ideas';
import {
  designRequest,
  formats,
  promptLimit,
  templateSlots,
} from '@/lib/design';
import { generateDesign } from '@/lib/design.functions';
import { errorMessage } from '@/lib/public-error';
import {
  keepDraftForSignIn,
  restoreSignInDraft,
  useDesignDraft,
} from '@/stores/design-draft';

export const Route = createFileRoute('/studio')({
  beforeLoad: ({ context }) => {
    if (!context.viewer) throw redirect({ to: '/sign-in', replace: true });
  },
  head: () => ({
    meta: [
      { title: 'Design studio | Sightline' },
      {
        name: 'description',
        content:
          'Generate a desktop or mobile interface mockup in your Sightline studio, browse visual prompt ideas, or revisit a recent design.',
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
  const navigate = useNavigate();
  const composer = useRef<HTMLDivElement>(null);
  const confirmedIdea = useRef(false);
  const { prompt, format, setPrompt, setFormat } = useDesignDraft();
  const [coachOpen, setCoachOpen] = useState(false);
  const [coachOpened, setCoachOpened] = useState(false);
  const [validation, setValidation] = useState('');
  const [ideaToUse, setIdeaToUse] = useState<DesignIdea | null>(null);
  const [usedIdea, setUsedIdea] = useState('');
  const [jobId, setJobId] = useState<string | null>(null);
  const history = useCapabilityJobs(signedIn ? 'text_to_image@2' : null);
  const live = useCapabilityJob(signedIn ? jobId : null);
  const runs = history.data ?? [];
  const latest = runs[0];
  const current = jobId ? live.data : latest;
  const statusQuery = jobId ? live : history;
  const running = current?.status === 'pending' && !statusQuery.isError;
  const waiting = Boolean(jobId && live.isPending);
  const start = useMutation({
    mutationFn: (data: z.infer<typeof designRequest>) =>
      generateDesign({ data }),
    onSuccess: ({ jobId }) => {
      setJobId(jobId);
      void history.refetch();
    },
  });

  useEffect(restoreSignInDraft, []);

  function applyIdea(idea: DesignIdea) {
    setPrompt(idea.prompt);
    setFormat(idea.format);
    setValidation('');
    if (start.isError) start.reset();
    setUsedIdea(idea.title);
  }

  function useIdea(idea: DesignIdea) {
    if (prompt.trim() && prompt !== idea.prompt) {
      confirmedIdea.current = false;
      setIdeaToUse(idea);
      return;
    }
    applyIdea(idea);
    composer.current?.querySelector('textarea')?.focus();
  }

  function submit() {
    if (start.isPending || running || waiting) return;
    const parsed = designRequest.safeParse({ prompt, format });
    if (!parsed.success) {
      setValidation(
        parsed.error.issues[0]?.message ?? 'Check your design prompt.'
      );
      return;
    }
    if (templateSlots.some((slot) => parsed.data.prompt.includes(slot))) {
      setValidation(
        'Replace the words in brackets with details for your project.'
      );
      return;
    }
    setValidation('');
    if (!signedIn) {
      keepDraftForSignIn(parsed.data);
      void navigate({ to: '/sign-in' });
      return;
    }
    start.mutate(parsed.data);
  }

  return (
    <WorkspaceFrame>
      <Reveal className="flex flex-col">
        <h1 className="mb-5 font-display text-[clamp(2.65rem,5.1vw,4.75rem)] leading-none font-light tracking-[-0.075em] sm:mb-7">
          Design studio
        </h1>
        <div className="grid items-stretch gap-6 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] xl:gap-8">
          <div className="flex min-w-0 flex-col">
            <div
              ref={composer}
              className="rounded-3xl border bg-card shadow-sight-surface focus-within:border-ring"
            >
              <PromptComposer
                value={prompt}
                onValueChange={(value) => {
                  setPrompt(value);
                  setValidation('');
                  setUsedIdea('');
                }}
                label="Design prompt"
                placeholder="What are you designing? Describe the audience, the main action, the elements to include, and the colors or style."
                maxLength={promptLimit}
                onSubmit={submit}
                className="rounded-3xl ring-0 focus-within:ring-0 [&_textarea]:min-h-32 lg:[&_textarea]:min-h-48"
                options={
                  <Select
                    items={formats.map(({ value, label }) => ({
                      value,
                      label,
                    }))}
                    value={format}
                    onValueChange={(value) => {
                      if (value) setFormat(value);
                    }}
                  >
                    <SelectTrigger aria-label="Mockup format">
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
                }
                submit={{
                  label: signedIn ? 'Generate mockup' : 'Sign in to generate',
                  size: 'bar',
                  className: 'hover:bg-landing-pink-edge',
                  busy: start.isPending,
                  disabled: running || waiting,
                }}
              />
              <Collapsible
                className="border-t"
                open={coachOpen}
                onOpenChange={(open) => {
                  setCoachOpen(open);
                  if (open) setCoachOpened(true);
                }}
              >
                <CollapsibleTrigger
                  render={
                    <Button
                      variant="ghost"
                      size="xl"
                      className="group w-full justify-between hover:bg-transparent hover:text-primary"
                    />
                  }
                >
                  Refine with AI
                  <ChevronDown
                    data-icon="inline-end"
                    className="transition-transform group-aria-expanded:rotate-180 motion-reduce:transition-none"
                  />
                </CollapsibleTrigger>
                <CollapsibleContent keepMounted>
                  {coachOpened ? (
                    <div className="h-[28rem] min-w-0 border-t bg-muted/35">
                      <AgentChat
                        agent="conversational_agent@14"
                        layout="page"
                        chats="menu"
                        title="Sightline design coach"
                        manage="/settings"
                        greeting="What should this screen help someone do?"
                        placeholder="Ask about your interface or design brief…"
                        promptDraft={prompt.trim()}
                        signIn={(flow) => (
                          <AuthFlow
                            {...flow}
                            align="center"
                            entry="full"
                            google="first"
                            labels="hidden"
                            title="Sign in to Sightline"
                            signUpTitle="Join Sightline"
                            description="Refine your design brief and keep your conversations."
                          />
                        )}
                        suggestions={[
                          'Help me narrow my idea to one screen',
                          'What should my design brief include?',
                        ]}
                        aiNote="You’re chatting with AI. Review its suggestions before adding them to your prompt."
                      />
                    </div>
                  ) : null}
                </CollapsibleContent>
              </Collapsible>
            </div>
            <p
              role="alert"
              className="mt-2 text-sm text-destructive empty:hidden"
            >
              {validation || (start.isError && errorMessage(start.error)) || ''}
            </p>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              <a
                href="#inspiration"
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
          </div>
          <div className={cn('grid min-w-0', { 'lg:self-start': coachOpen })}>
            <DesignCanvas
              current={current}
              currentId={jobId ?? latest?.jobId}
              runs={runs}
              running={running}
              checking={signedIn && statusQuery.isPending}
              problem={signedIn && statusQuery.isError}
              refreshing={statusQuery.isFetching}
              refresh={() => {
                void statusQuery.refetch();
              }}
            />
          </div>
        </div>
      </Reveal>
      <div className="mt-8 sm:mt-12">
        <InspirationGallery onUse={useIdea} />
      </div>
      <AlertDialog
        open={ideaToUse !== null}
        onOpenChange={(open) => {
          if (!open) setIdeaToUse(null);
        }}
      >
        <AlertDialogContent
          finalFocus={() => {
            if (!confirmedIdea.current) return true;
            composer.current?.scrollIntoView({ block: 'nearest' });
            return composer.current?.querySelector('textarea') ?? true;
          }}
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
