import { Link } from '@tanstack/react-router';

import { AuthFlow } from '@/components/auth-flow';
import { Logo } from '@/components/logo';
import { PrivacyChoices } from '@/components/privacy-choices';
import { Reveal } from '@/components/reveal';
import { ScreenStudy } from '@/components/screen-study';

export function SightlineAuth({ start }: { start: 'sign-in' | 'sign-up' }) {
  return (
    <main className="sightline-auth grid min-h-svh grid-rows-[auto_1fr] items-stretch bg-card md:grid-cols-[minmax(23rem,0.82fr)_minmax(0,1.18fr)] md:grid-rows-1 lg:grid-cols-[minmax(27rem,0.76fr)_minmax(0,1.24fr)]">
      <div className="relative isolate min-h-40 overflow-hidden bg-landing-deep md:order-2 md:m-3 md:ml-0 md:rounded-4xl lg:m-4 lg:ml-0">
        <ScreenStudy fit="panel" />
      </div>
      <div className="flex min-w-0 items-center justify-center px-6 py-8 sm:px-10 md:order-1 md:py-12">
        <Reveal className="flex w-full max-w-sm flex-col items-center">
          <Link
            to="/"
            aria-label="Sightline home"
            className="mb-7 inline-flex min-h-11 items-center outline-none focus-visible:ring-2 focus-visible:ring-ring md:mb-9"
          >
            <Logo />
          </Link>
          <AuthFlow
            start={start}
            next="/studio"
            entry="full"
            google="first"
            labels="hidden"
            align="center"
            headingClassName="text-[clamp(2.25rem,4vw,3.25rem)] leading-[1.02] font-light tracking-[-0.065em] wrap-break-word"
            className="[&_[data-slot=input]]:bg-background"
            title="Sign in to Sightline"
            signUpTitle="Join Sightline"
            description="Create HTML designs and return to your conversations."
            aside={
              <Link to="/" className="font-medium text-primary hover:underline">
                About Sightline
              </Link>
            }
          />
          <footer className="mt-6 w-full border-t pt-3 text-center text-sm text-muted-foreground empty:hidden">
            <PrivacyChoices className="min-h-11 underline-offset-4 hover:text-primary hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring" />
          </footer>
        </Reveal>
      </div>
    </main>
  );
}
