import { createFileRoute, Link, redirect } from '@tanstack/react-router';
import { cn } from 'cn';
import { ArrowUpRight, LogIn } from 'lucide-react';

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

function LandingPage() {
  return (
    <div className="relative isolate flex min-h-svh flex-col bg-landing-deep text-landing-paper">
      <LandingPrism />
      <header className="mx-auto flex w-full max-w-[100rem] items-center justify-between gap-4 px-6 py-4 sm:px-10 sm:py-6 lg:px-16">
        <Link
          to="/"
          aria-label="Sightline home"
          className="inline-flex min-h-11 items-center focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-landing-paper [&_svg]:text-current"
        >
          <Logo />
        </Link>
        <nav aria-label="Main navigation">
          <Link
            to="/sign-in"
            className={cn(
              buttonVariants({ variant: 'outline', size: 'lg' }),
              'border-landing-paper/55 bg-landing-deep/70 text-landing-paper hover:border-landing-paper hover:bg-landing-paper hover:text-landing-deep focus-visible:ring-landing-paper'
            )}
          >
            <PendingIcon to="/sign-in">
              <LogIn data-icon="inline-start" aria-hidden="true" />
            </PendingIcon>
            Sign in
          </Link>
        </nav>
      </header>

      <main className="mx-auto flex w-full max-w-[100rem] flex-1 flex-col justify-end px-6 pt-34 pb-[clamp(3.25rem,9svh,7rem)] sm:px-10 lg:justify-center lg:px-16 lg:pt-20 lg:pb-12">
        <Reveal className="w-full">
          <h1 className="font-display text-[clamp(2.875rem,12.4vw,6.25rem)] leading-[0.94] font-light tracking-[-0.065em] lg:text-[clamp(5.75rem,8.8vw,9rem)]">
            From prompt <br />
            to mockup.
          </h1>
          <p className="mt-6 max-w-[33ch] text-base leading-relaxed sm:mt-8 sm:text-lg">
            Describe a screen. Sightline turns it into a desktop or mobile
            mockup you can save as a PNG.
          </p>
          <Link
            to="/sign-up"
            className={cn(
              buttonVariants({ size: 'lg' }),
              'mt-6 bg-landing-paper text-landing-deep hover:bg-landing-petal focus-visible:ring-landing-paper motion-reduce:transition-none sm:mt-8'
            )}
          >
            Create an account
            <PendingIcon to="/sign-up">
              <ArrowUpRight data-icon="inline-end" aria-hidden="true" />
            </PendingIcon>
          </Link>
        </Reveal>
      </main>

      <footer className="mx-auto flex w-full max-w-[100rem] items-center justify-end px-6 pb-3 text-sm sm:px-10 sm:pb-5 lg:px-16">
        <PrivacyChoices className="min-h-11 underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-landing-paper" />
      </footer>
    </div>
  );
}
