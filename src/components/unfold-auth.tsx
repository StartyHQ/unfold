import { ClientOnly, Link } from '@tanstack/react-router';
import { useEffect, useState } from 'react';

import { AuthFlow } from '@/components/auth-flow';
import { UnfoldMark } from '@/components/logo';
import { PendingIcon } from '@/components/page-pending';
import { PrivacyChoices } from '@/components/privacy-choices';
import { Reveal } from '@/components/reveal';
import { readLandingDraft } from '@/stores/design-draft';

const scenes = [
  {
    name: 'Surfer',
    file: 'surfer',
    width: 2048,
    height: 1536,
    alt: 'A surfer inside a breaking wave at dusk',
  },
  {
    name: 'Car',
    file: 'car',
    width: 1800,
    height: 1800,
    alt: 'A car racing across a dusty plain',
  },
  {
    name: 'Stage',
    file: 'stage',
    width: 1800,
    height: 1800,
    alt: 'A performer standing in front of a concert crowd',
  },
];

function Band({
  start,
  next,
  handoff,
}: {
  start: 'sign-in' | 'sign-up';
  next: string;
  handoff?: boolean;
}) {
  const [prompt] = useState(() =>
    handoff ? readLandingDraft()?.prompt : undefined
  );
  return (
    <AuthFlow
      start={start}
      next={next}
      entry="email-first"
      layout="band"
      google="first"
      labels="hidden"
      align="center"
      title="Sign in to Unfold"
      signUpTitle="Create an account"
      description="Sign in or create an Unfold account."
      handoffPrompt={prompt}
    />
  );
}

export function UnfoldAuth({
  start,
  next = '/studio',
}: {
  start: 'sign-in' | 'sign-up';
  next?: string;
}) {
  const [active, setActive] = useState(0);
  const [manual, setManual] = useState(false);
  useEffect(() => {
    if (manual) return;
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const timer = window.setInterval(() => {
      if (!motion.matches && !document.hidden)
        setActive((current) => (current + 1) % scenes.length);
    }, 7000);
    return () => window.clearInterval(timer);
  }, [manual]);
  return (
    <main className="calm-ui calm-auth">
      <header className="calm-auth-top flex items-center justify-between">
        <Link
          to="/"
          aria-label="Unfold home"
          className="inline-flex min-h-11 items-center gap-2 text-lg font-semibold"
        >
          <PendingIcon to="/">
            <UnfoldMark className="size-6 text-primary" />
          </PendingIcon>
          unfold
        </Link>
        <div
          className="flex items-center"
          role="group"
          aria-label="Film frames"
        >
          {scenes.map((scene, index) => (
            <button
              key={scene.file}
              type="button"
              className="calm-frame-pick"
              aria-label={scene.name}
              aria-pressed={index === active}
              onClick={() => {
                setActive(index);
                setManual(true);
              }}
            >
              <span />
            </button>
          ))}
        </div>
      </header>
      <figure className="calm-film">
        {scenes.map((scene, index) => (
          <img
            key={scene.file}
            src={`/images/calm/${scene.file}.jpg`}
            width={scene.width}
            height={scene.height}
            alt={index === active ? scene.alt : ''}
            className={index === active ? 'is-active' : undefined}
            fetchPriority={index === 0 ? 'high' : 'low'}
          />
        ))}
        <Reveal className="calm-film-caption">
          <h1 className="calm-heading">Make a scene</h1>
        </Reveal>
      </figure>
      <section className="calm-auth-band" aria-label="Unfold account">
        <ClientOnly fallback={<Band start={start} next={next} />}>
          <Band start={start} next={next} handoff />
        </ClientOnly>
        <footer className="text-sm text-muted-foreground">
          <PrivacyChoices className="min-h-11 underline-offset-4 hover:underline" />
        </footer>
      </section>
    </main>
  );
}
