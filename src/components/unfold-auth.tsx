import { Link } from '@tanstack/react-router';

import { AuthFlow } from '@/components/auth-flow';
import { Logo } from '@/components/logo';
import { PendingIcon } from '@/components/page-pending';
import { PrivacyChoices } from '@/components/privacy-choices';
import { Reveal } from '@/components/reveal';
import { ScreenStudy } from '@/components/screen-study';

export function UnfoldAuth({
  start,
  next = '/studio',
}: {
  start: 'sign-in' | 'sign-up';
  next?: string;
}) {
  return (
    <main className="unfold-auth grid min-h-svh grid-cols-[minmax(0,1fr)] grid-rows-[auto_auto_1fr] items-stretch bg-sl-paper text-sl-ink md:grid-cols-[minmax(24rem,34%)_minmax(0,1fr)] md:grid-rows-[auto_1fr]">
      <div className="flex items-center justify-center px-5 py-2 md:col-start-1 md:row-start-1 md:justify-start md:px-8 md:py-4">
        <Link
          to="/"
          aria-label="Unfold home"
          className="inline-flex min-h-11 items-center outline-none focus-visible:ring-2 focus-visible:ring-sl-action"
        >
          <PendingIcon to="/">
            <Logo />
          </PendingIcon>
        </Link>
      </div>
      <figure className="unfold-auth-study relative isolate mx-4 flex min-h-50 items-end overflow-hidden rounded-3xl md:col-start-2 md:row-span-2 md:row-start-1 md:my-4 md:mr-4 md:ml-0 md:rounded-4xl">
        <ScreenStudy />
        <figcaption className="m-3 rounded-lg bg-sl-plum px-3 py-1.5 text-xs text-sl-plum-text md:m-5">
          Unfold interface study
        </figcaption>
      </figure>
      <div className="flex min-w-0 items-center justify-center px-6 pt-7 pb-4 sm:px-8 md:col-start-1 md:row-start-2 md:pt-4 md:pb-10">
        <Reveal className="flex w-full max-w-sm flex-col items-center">
          <AuthFlow
            start={start}
            next={next}
            entry="full"
            google="first"
            labels="hidden"
            align="center"
            headingClassName="font-unfold-heading text-[clamp(2rem,3vw,3rem)] leading-[1.04] font-bold tracking-[-0.055em] wrap-break-word"
            className="[&_.bg-primary]:bg-sl-action [&_.bg-primary]:text-sl-action-ink [&_.bg-primary:hover]:bg-sl-action/85 [&_.text-muted-foreground]:text-sl-muted [&_.text-primary]:text-sl-action [&_:is(a,button,input):focus-visible]:outline-2 [&_:is(a,button,input):focus-visible]:outline-offset-2 [&_:is(a,button,input):focus-visible]:outline-sl-action [&_[data-slot=button].border-input]:border-sl-control-line [&_[data-slot=button].border-input]:bg-sl-card [&_[data-slot=button].border-input:hover]:bg-sl-soft [&_[data-slot=input]]:border-sl-control-line [&_[data-slot=input]]:bg-sl-card [&_[data-slot=input]::placeholder]:text-sl-muted [&_[data-slot=input][aria-invalid=true]]:border-destructive"
            title="Sign in to Unfold"
            signUpTitle="Join Unfold"
            description="Create HTML designs and return to your conversations."
            aside={
              <Link
                to="/"
                className="font-medium text-sl-action hover:underline"
              >
                About Unfold
              </Link>
            }
          />
          <footer className="mt-6 w-full border-t border-sl-line pt-3 text-center text-sm text-sl-muted empty:hidden">
            <PrivacyChoices className="min-h-11 underline-offset-4 hover:text-sl-action hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sl-action" />
          </footer>
        </Reveal>
      </div>
    </main>
  );
}
