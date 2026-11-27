import { createFileRoute, Link, redirect } from '@tanstack/react-router';
import { cn } from 'cn';
import { ArrowDown, ArrowUpRight } from 'lucide-react';

import { LandingPrism } from '@/components/landing-prism';
import { Logo } from '@/components/logo';
import { PendingIcon } from '@/components/page-pending';
import { PrivacyChoices } from '@/components/privacy-choices';
import { Reveal } from '@/components/reveal';
import { buttonVariants } from '@/components/ui/button';

export const Route = createFileRoute('/')({
  beforeLoad: ({ context }) => {
    if (context.viewer) throw redirect({ to: '/studio', replace: true });
  },
  component: LandingPage,
});

const steps = [
  {
    title: 'Describe a screen',
    description:
      'Say who it’s for, what they should do, and how it should feel. Start from scratch or use a prompt template.',
  },
  {
    title: 'Generate a mockup',
    description:
      'Choose desktop or mobile and see your prompt become a single interface concept.',
  },
  {
    title: 'Take the PNG with you',
    description:
      'Save the image to share or place it in Figma as a reference. The PNG doesn’t contain editable layers.',
  },
];

function LandingPage() {
  return (
    <div className="flex min-h-svh flex-col bg-landing-paper text-landing-ink">
      <header className="border-b border-landing-ink/12">
        <div className="mx-auto flex min-h-18 max-w-[90rem] items-center justify-between gap-4 px-5 sm:px-9 xl:px-14">
          <Link
            to="/"
            aria-label="Sightline home"
            className="inline-flex min-h-11 items-center"
          >
            <Logo />
          </Link>
          <nav
            aria-label="Main navigation"
            className="flex items-center gap-5 sm:gap-8"
          >
            <Link
              to="/"
              hash="how-it-works"
              className="hidden min-h-8 items-center text-sm hover:underline sm:inline-flex"
            >
              How it works
            </Link>
            <Link
              to="/sign-in"
              className={cn(
                buttonVariants({ variant: 'outline', size: 'xl' }),
                'border-landing-ink/25 bg-transparent text-landing-ink'
              )}
            >
              Sign in
            </Link>
          </nav>
        </div>
      </header>

      <main className="flex-1">
        <section className="mx-auto grid max-w-[90rem] items-center gap-8 px-5 py-8 sm:px-9 sm:py-12 lg:grid-cols-[minmax(0,0.89fr)_minmax(0,1.11fr)] lg:gap-10 lg:py-14 xl:gap-14 xl:px-14">
          <Reveal className="min-w-0 lg:py-5">
            <h1 className="font-display text-[clamp(3.2rem,7.15vw,6.25rem)] leading-[0.96] font-normal tracking-[-0.058em]">
              From prompt <br />
              to mockup.
            </h1>
            <p className="mt-6 max-w-[34ch] text-lg leading-relaxed text-landing-copy sm:mt-7 sm:text-xl">
              Describe an interface and Sightline generates a desktop or mobile
              mockup you can save as a PNG.
            </p>
            <div className="mt-7 flex flex-wrap items-center gap-x-6 gap-y-2 sm:mt-9">
              <Link
                to="/sign-up"
                className={cn(
                  buttonVariants({ size: 'xl' }),
                  'bg-landing-ink text-landing-paper hover:bg-landing-action'
                )}
              >
                <PendingIcon to="/sign-up">
                  <ArrowUpRight data-icon="inline-start" aria-hidden="true" />
                </PendingIcon>
                Create an account
              </Link>
              <Link
                to="/"
                hash="how-it-works"
                className="inline-flex min-h-11 items-center gap-2 text-sm font-medium underline-offset-4 hover:underline sm:hidden"
              >
                How it works <ArrowDown aria-hidden="true" className="size-4" />
              </Link>
            </div>
          </Reveal>
          <LandingPrism />
        </section>

        <section
          id="how-it-works"
          aria-labelledby="workflow-title"
          className="scroll-mt-5 border-y border-landing-ink/12 bg-landing-band"
        >
          <div className="mx-auto grid max-w-[90rem] items-start gap-7 px-5 py-8 sm:px-9 sm:py-10 lg:grid-cols-[minmax(10rem,0.66fr)_minmax(0,2.34fr)] lg:gap-12 xl:px-14">
            <h2
              id="workflow-title"
              className="font-display text-3xl leading-tight font-normal tracking-tight"
            >
              How it works
            </h2>
            <ol className="grid items-start gap-6 sm:grid-cols-3 sm:gap-7">
              {steps.map((step, index) => (
                <li
                  key={step.title}
                  className="grid grid-cols-[auto_minmax(0,1fr)] items-baseline gap-x-3 border-t border-landing-ink/20 pt-3"
                >
                  <span
                    aria-hidden="true"
                    className="text-xs font-medium text-landing-action tabular-nums"
                  >
                    0{index + 1}
                  </span>
                  <div>
                    <h3 className="text-base font-semibold">{step.title}</h3>
                    <p className="mt-1.5 max-w-[33ch] text-sm leading-relaxed text-landing-copy">
                      {step.description}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </section>
      </main>

      <footer className="mx-auto flex w-full max-w-[90rem] flex-wrap items-center justify-between gap-3 px-5 py-3 text-sm text-landing-copy sm:px-9 xl:px-14">
        <Link
          to="/"
          className="inline-flex min-h-11 items-center hover:underline"
        >
          Sightline
        </Link>
        <PrivacyChoices className="min-h-11 hover:underline" />
      </footer>
    </div>
  );
}
