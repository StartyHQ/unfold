import { createFileRoute, Link } from '@tanstack/react-router';
import { Check, Circle } from 'lucide-react';
import { Reveal } from '@/components/reveal';
import { buttonVariants } from '@/components/ui/button';
import { WorkspaceFrame } from '@/components/workspace-frame';
import { completedFields, stages, totalFields } from '@/lib/audience-brief';
import { useBriefStore } from '@/stores/brief-store';

export const Route = createFileRoute('/review')({
  head: () => ({
    meta: [
      { title: 'Brief review | Sightline' },
      {
        name: 'description',
        content:
          'Check your audience brief for gaps and use a short review checklist to connect your evidence, design decision, and prototype test before handoff.',
      },
    ],
  }),
  component: Review,
});

function Review() {
  const { brief, setStage } = useBriefStore();
  const completed = completedFields(brief);
  return (
    <WorkspaceFrame>
      <Reveal className="mb-8 max-w-2xl">
        <h1 className="font-heading text-4xl font-semibold tracking-tight sm:text-6xl">
          Review your brief
        </h1>
        <p className="mt-3 text-base leading-relaxed text-muted-foreground">
          Catch gaps, then check that your design priority follows from what you
          know about your audience.
        </p>
      </Reveal>
      <div className="grid items-stretch gap-5 lg:grid-cols-[1.3fr_1fr]">
        <section className="rounded-2xl border bg-card px-5 py-6 sm:px-8">
          <h2 className="font-heading text-2xl font-semibold tracking-tight">
            Coverage
          </h2>
          <p className="mt-1 mb-4 text-sm text-muted-foreground">
            {completed} of {totalFields} prompts answered
          </p>
          {stages.map(({ label, fields }, index) => (
            <section
              key={label}
              className="flex flex-wrap items-center justify-between gap-3 border-t py-4 last:pb-0"
            >
              <div>
                <h3 className="mb-2 text-sm font-semibold">{label}</h3>
                <ul className="space-y-2">
                  {fields.map(({ id, label }) => {
                    const filled = Boolean(brief[id].trim());
                    const Icon = filled ? Check : Circle;
                    return (
                      <li
                        key={id}
                        className="flex items-center gap-2 text-sm text-muted-foreground"
                      >
                        <Icon
                          aria-hidden="true"
                          className={filled ? 'size-4 text-primary' : 'size-4'}
                        />
                        {label}
                        <span className="sr-only">
                          {filled ? ': answered' : ': not answered'}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </div>
              <Link
                to="/"
                onClick={() => setStage(index)}
                className={buttonVariants({ variant: 'outline', size: 'lg' })}
              >
                Edit {label.toLowerCase()}
              </Link>
            </section>
          ))}
        </section>
        <section className="flex flex-col rounded-2xl border bg-proof px-5 py-6 text-proof-foreground sm:px-8">
          <h2 className="font-heading text-2xl font-semibold tracking-tight">
            Before you hand it off
          </h2>
          <dl className="mt-2 mb-5 divide-y divide-border">
            <div className="py-4">
              <dt className="font-semibold">
                Separate evidence from assumptions.
              </dt>
              <dd className="mt-1 text-sm leading-relaxed">
                Could a teammate tell what came from research and what still
                needs validation?
              </dd>
            </div>
            <div className="py-4">
              <dt className="font-semibold">
                Trace the decision back to the barrier.
              </dt>
              <dd className="mt-1 text-sm leading-relaxed">
                If you removed the proposed feature, would the priority still
                describe what the audience needs?
              </dd>
            </div>
            <div className="py-4">
              <dt className="font-semibold">Make success observable.</dt>
              <dd className="mt-1 text-sm leading-relaxed">
                What would you watch someone do in Figma or a prototype to know
                if the priority is right?
              </dd>
            </div>
          </dl>
          <Link
            to="/"
            className={buttonVariants({
              size: 'lg',
              className: 'mt-auto self-start',
            })}
          >
            Back to workspace
          </Link>
        </section>
      </div>
    </WorkspaceFrame>
  );
}
