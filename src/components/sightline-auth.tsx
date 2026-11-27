import { Link } from '@tanstack/react-router';

import { AuthFlow } from '@/components/auth-flow';
import { Logo } from '@/components/logo';
import { PrivacyChoices } from '@/components/privacy-choices';

export function SightlineAuth({ start }: { start: 'sign-in' | 'sign-up' }) {
  return (
    <main className="flex min-h-svh items-center justify-center bg-sky-board sight-grid sm:p-8">
      <div className="w-full max-w-md self-start sm:self-auto sm:overflow-hidden sm:rounded-3xl sm:border sm:bg-card sm:shadow-sm">
        <div className="flex min-h-24 items-center justify-center sm:min-h-0 sm:pt-9">
          <Link to="/" aria-label="Sightline design studio">
            <Logo />
          </Link>
        </div>
        <div className="bg-card px-6 py-8 sm:px-10">
          <AuthFlow
            start={start}
            next="/"
            entry="full"
            google="first"
            labels="hidden"
            align="center"
            title="Sign in to Sightline"
            signUpTitle="Join Sightline"
            description="Generate mockups and revisit your recent designs."
            aside={
              <Link to="/" className="font-medium text-primary hover:underline">
                Design studio
              </Link>
            }
          />
          <div className="mt-5 flex items-center justify-center">
            <PrivacyChoices />
          </div>
        </div>
      </div>
    </main>
  );
}
