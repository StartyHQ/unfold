import { useMutation } from '@tanstack/react-query';
import { createFileRoute, redirect, useNavigate } from '@tanstack/react-router';
import { LayoutDashboard, PanelsTopLeft, Smartphone } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { z } from 'zod';

import { DesignCanvas } from '@/components/design-canvas';
import { Reveal } from '@/components/reveal';
import { PromptComposer } from '@/components/studio/prompt-composer';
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
import { designRequest, formats, promptLimit, starters } from '@/lib/design';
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
          'Generate a desktop or mobile interface mockup in your Sightline studio, start with a prompt template, or revisit a recent design.',
      },
      { name: 'robots', content: 'noindex' },
    ],
  }),
  component: DesignStudio,
});

const starterIcons = [PanelsTopLeft, Smartphone, LayoutDashboard] as const;
const templateSlots = starters.flatMap(
  ({ prompt }) => prompt.match(/\[[^\]]+\]/g) ?? []
);

function DesignStudio() {
  const { viewer } = Route.useRouteContext();
  return (
    <DesignWorkspace key={viewer?.id ?? 'guest'} signedIn={Boolean(viewer)} />
  );
}

function DesignWorkspace({ signedIn }: { signedIn: boolean }) {
  const navigate = useNavigate();
  const composer = useRef<HTMLDivElement>(null);
  const { prompt, format, setPrompt, setFormat } = useDesignDraft();
  const [validation, setValidation] = useState('');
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
      <Reveal className="flex flex-1 flex-col">
        <h1 className="mb-5 font-display text-[clamp(2.65rem,5.1vw,4.75rem)] leading-none font-light tracking-[-0.075em] sm:mb-7">
          Design studio
        </h1>
        <div className="grid flex-1 items-stretch gap-7 lg:grid-cols-[minmax(0,0.78fr)_minmax(0,1.22fr)] xl:gap-9">
          <div className="min-w-0">
            <div ref={composer}>
              <PromptComposer
                value={prompt}
                onValueChange={(value) => {
                  setPrompt(value);
                  setValidation('');
                }}
                label="Design prompt"
                placeholder="What are you designing? Describe the audience, the main action, the elements to include, and the colors or style."
                maxLength={promptLimit}
                onSubmit={submit}
                className="rounded-3xl border shadow-sight-surface ring-0 focus-within:border-ring [&_textarea]:min-h-32 sm:[&_textarea]:min-h-38"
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
            </div>
            <p
              role="alert"
              className="mt-2 text-sm text-destructive empty:hidden"
            >
              {validation || (start.isError && errorMessage(start.error)) || ''}
            </p>
            <section aria-labelledby="starter-title" className="mt-7">
              <h2 id="starter-title" className="text-base font-semibold">
                Start with a template
              </h2>
              <p className="mt-1 mb-3 text-sm text-muted-foreground">
                Choose a starter, then replace the bracketed details.
              </p>
              <div className="overflow-hidden rounded-2xl border bg-card shadow-sight-surface">
                {starters.map((starter, index) => {
                  const Icon = starterIcons[index] ?? PanelsTopLeft;
                  return (
                    <button
                      key={starter.label}
                      type="button"
                      onClick={() => {
                        setPrompt(starter.prompt);
                        setFormat(starter.format);
                        setValidation('');
                        composer.current?.querySelector('textarea')?.focus();
                      }}
                      className="flex min-h-16 w-full items-center gap-3 border-b px-3.5 py-2.5 text-left outline-none last:border-b-0 hover:bg-secondary focus-visible:bg-secondary focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
                    >
                      <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-secondary text-secondary-foreground">
                        <Icon className="size-4" aria-hidden="true" />
                      </span>
                      <span className="min-w-0">
                        <span className="block text-sm font-semibold">
                          {starter.label}
                        </span>
                        <span className="block text-sm text-muted-foreground">
                          {starter.detail}
                        </span>
                      </span>
                      <span
                        aria-hidden="true"
                        className="ml-auto shrink-0 text-xs font-medium text-primary"
                      >
                        Use
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
          </div>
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
      </Reveal>
    </WorkspaceFrame>
  );
}
