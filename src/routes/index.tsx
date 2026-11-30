import { createFileRoute, Link } from '@tanstack/react-router';
import { cn } from 'cn';
import { ArrowUpRight, LogIn } from 'lucide-react';

import { Logo } from '@/components/logo';
import { PendingIcon } from '@/components/page-pending';
import { PrivacyChoices } from '@/components/privacy-choices';
import { Reveal } from '@/components/reveal';
import { ScreenStudy } from '@/components/screen-study';
import { AccountButton } from '@/components/studio/account-button';
import { buttonVariants } from '@/components/ui/button';

export const Route = createFileRoute('/')({
  component: LandingPage,
});

function LandingPage() {
  const { viewer } = Route.useRouteContext();

  return (
    <div className="relative isolate flex min-h-svh flex-col bg-landing-deep text-landing-paper">
      <ScreenStudy />
      <header className="mx-auto flex w-full max-w-[100rem] items-center justify-between gap-4 px-6 py-4 sm:px-10 sm:py-6 lg:px-16">
        <Link
          to="/"
          aria-label="Sightline home"
          className="inline-flex min-h-11 items-center focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-landing-paper [&_svg]:text-current"
        >
          <Logo />
        </Link>
        <nav aria-label="Main navigation" className="max-w-48 min-w-0">
          {viewer ? (
            <AccountButton tone="inverse" settingsTo="/settings" />
          ) : (
            <Link
              to="/sign-in"
              className={cn(
                buttonVariants({ variant: 'outline', size: 'lg' }),
                'border-landing-paper/45 bg-landing-deep/65 text-landing-paper hover:border-landing-paper hover:bg-landing-paper hover:text-landing-deep focus-visible:ring-landing-paper motion-reduce:transition-none'
              )}
            >
              <PendingIcon to="/sign-in">
                <LogIn data-icon="inline-start" aria-hidden="true" />
              </PendingIcon>
              Sign in
            </Link>
          )}
        </nav>
      </header>

      <main className="mx-auto flex w-full max-w-[100rem] flex-1 flex-col justify-end px-6 pt-[clamp(11rem,32svh,22rem)] pb-[clamp(2.5rem,9.5svh,6.25rem)] sm:px-10 lg:justify-center lg:px-16 lg:py-12">
        <Reveal className="w-full">
          <h1 className="font-display text-[clamp(2.65rem,13vw,6.5rem)] leading-[0.91] font-light tracking-[-0.075em] lg:text-[clamp(5.75rem,9.2vw,10rem)]">
            From prompt <br />
            to HTML.
          </h1>
          <p className="mt-6 max-w-[34ch] text-base leading-relaxed text-landing-paper/85 sm:mt-8 sm:text-lg">
            Describe a desktop or mobile screen. Preview the design and download
            it as HTML.
          </p>
          <Link
            to="/studio"
            className={cn(
              buttonVariants({ size: 'lg' }),
              'mt-6 bg-landing-action text-landing-paper hover:bg-landing-pink-edge focus-visible:ring-landing-paper motion-reduce:transition-none sm:mt-8'
            )}
          >
            Build your design
            <PendingIcon to="/studio">
              <ArrowUpRight data-icon="inline-end" aria-hidden="true" />
            </PendingIcon>
          </Link>
        </Reveal>
      </main>

      <footer className="mx-auto w-full max-w-[100rem] px-6 pb-2 text-sm sm:px-10 sm:pb-4 lg:px-16">
        <div className="flex items-center justify-end border-t border-landing-paper/20 pt-1">
          <PrivacyChoices className="min-h-11 underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-landing-paper" />
        </div>
      </footer>
    </div>
  );
}
