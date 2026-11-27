import { createFileRoute, Link } from '@tanstack/react-router';
import { Reveal } from '@/components/reveal';
import { buttonVariants } from '@/components/ui/button';
import { WorkspaceFrame } from '@/components/workspace-frame';
import { useBriefStore } from '@/stores/brief-store';

export const Route = createFileRoute('/field-guide')({
  head: () => ({
    meta: [
      { title: 'Field guide | Sightline' },
      {
        name: 'description',
        content:
          'Learn how to define a useful audience, separate observations from assumptions, and turn a design priority into something your team can test.',
      },
    ],
  }),
  component: FieldGuide,
});

const guide = [
  {
    label: 'Audience',
    title: 'Name the job, not just the demographic.',
    description:
      'A group is useful when its members share a goal or constraint that changes the design. Start with the most important group for this brief. If two groups have different goals, write separate briefs rather than blending them.',
    prompt: 'What would this person say they came here to do?',
  },
  {
    label: 'Context',
    title: 'Describe the moment, then the friction.',
    description:
      'Start with where the person is and what triggered the need. Consider the device, available time, accessibility needs, and what they already know. Keep observed barriers separate from guesses you still need to check.',
    prompt: 'What happened the last time they tried to do this?',
  },
  {
    label: 'Direction',
    title: 'Commit to one choice you can test.',
    description:
      'Pick a design priority that addresses the barrier you named. If it doesn’t change what you’ll build, make it more specific. Before you open Figma, decide what you’d need to see in a test to keep the choice.',
    prompt:
      'What could someone do in a prototype that they struggle to do today?',
  },
];

function FieldGuide() {
  const setStage = useBriefStore((state) => state.setStage);
  return (
    <WorkspaceFrame>
      <Reveal className="mb-8 max-w-2xl">
        <h1 className="font-heading text-4xl font-semibold tracking-tight sm:text-6xl">
          Field guide
        </h1>
        <p className="mt-3 text-base leading-relaxed text-muted-foreground">
          Use these prompts to turn research notes into a brief your team can
          design and test against.
        </p>
      </Reveal>
      <div className="overflow-hidden rounded-2xl border bg-card">
        {guide.map(({ label, title, description, prompt }, index) => (
          <section
            key={label}
            className="grid items-start gap-3 border-b px-5 py-6 last:border-0 sm:px-8 md:grid-cols-[9rem_minmax(0,1fr)_auto] md:gap-7"
          >
            <div className="flex items-center gap-2 text-sm font-semibold text-primary">
              <span className="grid size-7 place-items-center rounded-full bg-secondary text-xs">
                0{index + 1}
              </span>
              {label}
            </div>
            <div>
              <h2 className="font-heading text-xl font-semibold tracking-tight">
                {title}
              </h2>
              <p className="mt-2 max-w-[68ch] text-sm leading-relaxed text-muted-foreground">
                {description}
              </p>
              <p className="mt-4 border-l-2 border-primary pl-3 text-sm font-medium">
                {prompt}
              </p>
            </div>
            <Link
              to="/"
              onClick={() => setStage(index)}
              className={buttonVariants({
                variant: 'outline',
                size: 'lg',
                className: 'justify-self-start',
              })}
            >
              Write {label.toLowerCase()}
            </Link>
          </section>
        ))}
      </div>
    </WorkspaceFrame>
  );
}
