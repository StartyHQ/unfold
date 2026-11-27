import { createFileRoute, Link } from '@tanstack/react-router';
import { cn } from 'cn';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CircleHelp,
  Copy,
  Download,
  FileText,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { SightlineMark } from '@/components/logo';
import { Reveal } from '@/components/reveal';
import { Button, buttonVariants } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { toast } from '@/components/ui/toast';
import { WorkspaceFrame } from '@/components/workspace-frame';
import {
  briefAsText,
  briefFileName,
  completedFields,
  fieldLimit,
  stages,
  titleLimit,
  totalFields,
  type Brief,
} from '@/lib/audience-brief';
import { errorMessage, PublicError } from '@/lib/public-error';
import { useBriefStore } from '@/stores/brief-store';

export const Route = createFileRoute('/')({ component: Workspace });

function Workspace() {
  const { brief, stageIndex, setStage, setField } = useBriefStore();
  const stage = stages[stageIndex] ?? stages[0];
  const completed = completedFields(brief);
  const canExport = completed > 0 || Boolean(brief.title.trim());
  const [copying, setCopying] = useState(false);
  const stageTitle = useRef<HTMLHeadingElement>(null);
  const focusNextStage = useRef(false);

  useEffect(() => {
    if (!focusNextStage.current) return;
    focusNextStage.current = false;
    stageTitle.current?.focus();
  }, [stageIndex]);

  function moveStage(index: number, focusHeading = false) {
    if (index === stageIndex) return;
    focusNextStage.current = focusHeading;
    setStage(index);
  }

  async function copyBrief() {
    setCopying(true);
    try {
      await navigator.clipboard.writeText(briefAsText(brief));
      toast.add({
        title: 'Brief copied',
        description: 'Paste it into Figma, a document, or a message.',
        type: 'success',
      });
    } catch {
      toast.add({
        title: 'Couldn’t copy the brief',
        description: errorMessage(
          new PublicError('Download the text file instead.')
        ),
        type: 'error',
      });
    } finally {
      setCopying(false);
    }
  }

  function downloadBrief() {
    try {
      const blob = new Blob([briefAsText(brief)], {
        type: 'text/plain;charset=utf-8',
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = briefFileName(brief.title);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      toast.add({ title: 'Brief download started', type: 'success' });
    } catch (error) {
      toast.add({
        title: 'Couldn’t download the brief',
        description: errorMessage(error),
        type: 'error',
      });
    }
  }

  return (
    <WorkspaceFrame>
      <Reveal className="mb-8 flex flex-col gap-5 sm:mb-9 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-heading text-4xl leading-none font-semibold tracking-tight sm:text-6xl">
            Audience brief
          </h1>
          <p className="mt-4 max-w-lg text-base leading-relaxed text-muted-foreground">
            Define who you’re designing for, what gets in their way, and what
            your design should do about it.
          </p>
        </div>
        <div className="flex flex-col gap-2 sm:items-end">
          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="lg"
              variant="outline"
              disabled={!canExport}
              loading={copying}
              onClick={() => void copyBrief()}
            >
              <Copy aria-hidden="true" data-icon="inline-start" /> Copy brief
            </Button>
            <Button size="lg" disabled={!canExport} onClick={downloadBrief}>
              <Download aria-hidden="true" data-icon="inline-start" /> Export
              text
            </Button>
          </div>
          <p className="text-xs leading-relaxed text-muted-foreground">
            Drafts aren’t kept when you refresh. Copy or export to keep a
            version.
          </p>
        </div>
      </Reveal>

      <div className="grid items-stretch gap-5 lg:grid-cols-[1.04fr_1fr]">
        <section
          aria-label="Brief editor"
          className="flex min-w-0 flex-col overflow-hidden rounded-2xl border bg-card"
        >
          <nav
            aria-label="Brief steps"
            className="grid grid-cols-3 items-stretch border-b bg-card px-2 sm:px-5"
          >
            {stages.map(({ label, fields }, index) => {
              const active = index === stageIndex;
              const done = fields.every(({ id }) => brief[id].trim());
              return (
                <button
                  key={label}
                  type="button"
                  aria-current={active ? 'step' : undefined}
                  onClick={() => moveStage(index)}
                  className={cn(
                    'relative flex min-h-13 min-w-0 items-center justify-center gap-1.5 border-b-2 border-transparent px-1 text-sm font-medium text-muted-foreground outline-none hover:text-foreground focus-visible:bg-secondary sm:gap-2.5',
                    {
                      'border-primary text-primary hover:text-primary': active,
                    }
                  )}
                >
                  <span
                    className={cn(
                      'grid size-6 shrink-0 place-items-center rounded-full bg-muted text-xs tabular-nums',
                      {
                        'bg-primary text-primary-foreground': active,
                        'bg-secondary text-secondary-foreground':
                          !active && done,
                      }
                    )}
                  >
                    {done ? (
                      <Check aria-hidden="true" className="size-3.5" />
                    ) : (
                      index + 1
                    )}
                  </span>
                  {label}
                  {done && <span className="sr-only">, complete</span>}
                </button>
              );
            })}
          </nav>

          <div className="flex-1 px-5 py-6 sm:px-8 sm:py-7">
            <h2
              ref={stageTitle}
              tabIndex={-1}
              className="font-heading text-2xl font-semibold tracking-tight focus:outline-none sm:text-3xl"
            >
              {stage.title}
            </h2>
            <div
              key={stageIndex}
              className={
                stageIndex !== 0 ? 'motion-safe:animate-change' : undefined
              }
            >
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                {stage.description}
              </p>
              <div className="mt-5 space-y-4">
                {stageIndex === 0 && (
                  <div className="space-y-2">
                    <label
                      htmlFor="brief-title"
                      className="block text-sm font-semibold"
                    >
                      Brief title{' '}
                      <span className="ml-1 font-normal text-muted-foreground">
                        (optional)
                      </span>
                    </label>
                    <Input
                      id="brief-title"
                      className="h-10 bg-card px-3"
                      maxLength={titleLimit}
                      value={brief.title}
                      placeholder="Name this project or initiative"
                      onChange={(event) =>
                        setField('title', event.target.value)
                      }
                    />
                  </div>
                )}
                {stage.fields.map(({ id, label, hint, placeholder }) => (
                  <div key={id}>
                    <label
                      htmlFor={`brief-${id}`}
                      className="block text-sm font-semibold"
                    >
                      {label}
                    </label>
                    <p
                      id={`hint-${id}`}
                      className="mt-1 text-sm leading-snug text-muted-foreground"
                    >
                      {hint}
                    </p>
                    <Textarea
                      id={`brief-${id}`}
                      aria-describedby={`hint-${id}`}
                      className="mt-2 min-h-19 resize-y bg-card px-3"
                      rows={2}
                      maxLength={fieldLimit}
                      value={brief[id]}
                      placeholder={placeholder}
                      onChange={(event) => setField(id, event.target.value)}
                    />
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t px-5 py-3.5 sm:px-8">
            {stageIndex > 0 ? (
              <Button
                size="lg"
                variant="outline"
                onClick={() => moveStage(stageIndex - 1, true)}
              >
                <ArrowLeft aria-hidden="true" data-icon="inline-start" /> Back
              </Button>
            ) : (
              <Link
                to="/field-guide"
                className="inline-flex min-h-10 items-center gap-1.5 text-sm font-medium text-primary underline-offset-4 hover:underline"
              >
                <CircleHelp aria-hidden="true" className="size-4" /> Writing
                tips
              </Link>
            )}
            {stageIndex < stages.length - 1 ? (
              <Button size="lg" onClick={() => moveStage(stageIndex + 1, true)}>
                Next: {stages[stageIndex + 1]?.label}{' '}
                <ArrowRight aria-hidden="true" data-icon="inline-end" />
              </Button>
            ) : (
              <Link to="/review" className={buttonVariants({ size: 'lg' })}>
                Review brief{' '}
                <ArrowRight aria-hidden="true" data-icon="inline-end" />
              </Link>
            )}
          </div>
        </section>

        <BriefPreview brief={brief} completed={completed} />
      </div>
    </WorkspaceFrame>
  );
}

function BriefPreview({
  brief,
  completed,
}: {
  brief: Brief;
  completed: number;
}) {
  return (
    <section
      aria-labelledby="preview-title"
      className="flex min-w-0 flex-col overflow-hidden rounded-2xl border bg-proof"
    >
      <header className="flex min-h-13 items-center justify-between gap-2 border-b bg-card px-5 sm:px-6">
        <h2
          id="preview-title"
          className="flex items-center gap-2 text-sm font-semibold"
        >
          <FileText aria-hidden="true" className="size-4 text-primary" /> Live
          preview
        </h2>
        <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
          <progress
            className="sr-only"
            aria-label="Brief fields filled"
            value={completed}
            max={totalFields}
          />
          <div aria-hidden="true" className="flex items-center gap-0.5">
            {Array.from({ length: totalFields }, (_, index) => (
              <span
                key={index}
                className={cn('h-1.5 w-2 rounded-full bg-input', {
                  'bg-primary': index < completed,
                })}
              />
            ))}
          </div>
          <span>
            {completed}/{totalFields} filled
          </span>
        </div>
      </header>

      <div className="flex flex-1 flex-col justify-center p-4 sm:p-7">
        <article
          aria-label="Audience brief preview"
          className="flex flex-1 flex-col rounded-lg border border-t-4 border-t-primary bg-card px-5 pt-5 pb-4 sm:px-7 sm:pt-6"
        >
          <div className="flex items-start justify-between gap-3">
            <h3 className="min-w-0 font-heading text-2xl leading-tight font-semibold tracking-tight wrap-anywhere sm:text-3xl">
              {brief.title.trim() || 'Untitled brief'}
            </h3>
            <SightlineMark className="mt-1 size-5 shrink-0 text-primary" />
          </div>
          <div className="mt-4">
            {stages.map((stage, index) => (
              <section
                key={stage.label}
                className="grid items-start gap-2 border-t py-3.5 sm:grid-cols-[7.4rem_1fr] sm:gap-3"
              >
                <h4 className="flex items-center gap-2 text-sm font-semibold">
                  <span
                    aria-hidden="true"
                    className="text-xs font-medium text-primary tabular-nums"
                  >
                    0{index + 1}
                  </span>
                  {stage.label}
                </h4>
                <dl className="min-w-0 space-y-2 text-sm">
                  {stage.fields.map(({ id, label }) => (
                    <div key={id}>
                      <dt className="inline font-medium">{label}: </dt>
                      <dd
                        className={cn(
                          'inline wrap-anywhere whitespace-pre-wrap',
                          { 'text-muted-foreground': !brief[id].trim() }
                        )}
                      >
                        {brief[id].trim() || 'Not yet defined'}
                      </dd>
                    </div>
                  ))}
                </dl>
              </section>
            ))}
          </div>
          <div className="mt-auto border-t pt-3 text-xs text-muted-foreground">
            Working draft
          </div>
        </article>
        <p className="mt-3 text-center text-xs text-proof-foreground">
          Your brief updates as you write.
        </p>
      </div>
    </section>
  );
}
