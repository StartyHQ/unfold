import { cn } from 'cn';
import { REGEXP_ONLY_DIGITS } from 'input-otp';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';

import { Button } from '@/components/ui/button';
import { DialogTitle } from '@/components/ui/dialog';
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { GoogleMark } from '@/components/ui/google-mark';
import {
  InputOTP,
  InputOTPGroup,
  InputOTPSlot,
} from '@/components/ui/input-otp';
import { MarketingConsent } from '@/components/marketing-consent';
import { useSignInChange } from '@/hooks/use-sign-in-change';
import {
  authClient,
  authErrorMessage,
  ownPath,
  sendEmailCode,
  signInOrSendCode,
  signInWithGoogle,
  signUpAndSendCode,
} from '@/lib/auth-client';
import {
  keepMarketingChoice,
  NO_MARKETING,
  type MarketingChoice,
} from '@/lib/marketing-choice';

type Step = 'sign-in' | 'sign-up' | 'code' | 'forgot' | 'reset';
type Busy = 'google' | 'form' | 'resend' | null;
const RESEND_S = 30;

// Sign-up, sign-in, "Continue with Google", the emailed 6-digit code and "Forgot password?", complete: the sign-in page is
// The sign-in and sign-up pages share this flow. It always asks
// for the code before anyone gets in, with a box to type it and "Send a new code", switches between
// its screens itself, and tells the app who's signed in (useSignInChange). Style the page around it.
// The marketing box (<MarketingConsent />) stands before the first button that signs someone up,
// Google's too, and the choice goes with the sign-up: across Google's redirect as well.
export function AuthFlow({
  start = 'sign-in',
  next = '/',
  title,
  signUpTitle,
  description,
  aside,
  entry = 'full',
  google = 'first',
  labels = 'shown',
  align = 'start',
  className,
  headingClassName,
  inDialog = false,
  layout = 'stack',
  handoffPrompt,
}: {
  start?: 'sign-in' | 'sign-up';
  // Only the app's own paths are followed, so a `?next=` from the address can go straight in.
  next?: string;
  title?: string;
  // The sign-up screen's heading; without it `title` heads both.
  signUpTitle?: string;
  description?: string;
  aside?: ReactNode;
  // 'email-first' asks for the email alone, then the rest, as ChatGPT and Vercel do.
  entry?: 'full' | 'email-first';
  google?: 'first' | 'last';
  labels?: 'shown' | 'hidden';
  align?: 'start' | 'center';
  className?: string;
  headingClassName?: string;
  // Its heading titles the dialog, so the page keeps its one h1 (AgentChat sets it).
  inDialog?: boolean;
  layout?: 'stack' | 'band';
  handoffPrompt?: string;
}) {
  const signInChange = useSignInChange();
  const to = ownPath(next);
  const [step, setStep] = useState<Step>(start);
  const [fromSignUp, setFromSignUp] = useState(start === 'sign-up');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [marketing, setMarketing] = useState<MarketingChoice>(NO_MARKETING);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState<Busy>(null);
  const [wait, setWait] = useState(0);
  const [emailOnly, setEmailOnly] = useState(entry === 'email-first');
  const codeBox = useRef<HTMLInputElement>(null);
  const passwordBox = useRef<HTMLInputElement>(null);

  // The code box takes the cursor when its screen opens, ready for the code from the email.
  useEffect(() => {
    if (step === 'code' || step === 'reset') codeBox.current?.focus();
  }, [step]);

  useEffect(() => {
    if (!emailOnly && entry === 'email-first') passwordBox.current?.focus();
  }, [emailOnly, entry]);

  // Back from Google's page, the browser may show this page as it was left: waiting.
  useEffect(() => {
    const shown = (event: PageTransitionEvent) => {
      if (event.persisted) setBusy(null);
    };
    window.addEventListener('pageshow', shown);
    return () => window.removeEventListener('pageshow', shown);
  }, []);

  useEffect(() => {
    if (wait <= 0) return;
    const timer = window.setTimeout(() => setWait((s) => s - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [wait]);

  const go = (to: Step, message: string | null = null) => {
    setStep(to);
    setError(null);
    setNotice(message);
    setCode('');
    if (to === 'sign-in' || to === 'sign-up')
      setEmailOnly(entry === 'email-first');
  };

  async function attempt(work: () => Promise<void>, by: Busy = 'form') {
    setBusy(by);
    setError(null);
    try {
      await work();
    } catch (failure) {
      setError(authErrorMessage(failure));
    } finally {
      setBusy(null);
    }
  }

  const signUp = () =>
    attempt(async () => {
      await signUpAndSendCode({
        name: name.trim(),
        email: email.trim(),
        password,
      });
      setFromSignUp(true);
      setWait(RESEND_S);
      go('code');
    });

  const signIn = () =>
    attempt(async () => {
      const result = await signInOrSendCode({ email: email.trim(), password });
      if (result === 'signed_in') return signInChange('signed_in', to);
      setFromSignUp(false);
      setWait(RESEND_S);
      go('code');
    });

  // The first right code finishes a sign-up, also one left unconfirmed before this sign-in.
  const confirm = (otp = code) =>
    attempt(async () => {
      const { error: failed } = await authClient.emailOtp.verifyEmail({
        email: email.trim(),
        otp,
      });
      if (failed) throw failed;
      await signInChange('signed_up', to, { marketing });
    });

  // Google leaves the page: a sign-up keeps the box's choice in this tab for its return.
  const withGoogle = () =>
    attempt(async () => {
      keepMarketingChoice(step === 'sign-up' ? marketing : null);
      try {
        await signInWithGoogle(to);
      } catch (failure) {
        keepMarketingChoice(null);
        throw failure;
      }
    }, 'google');

  const resend = () =>
    attempt(async () => {
      await sendEmailCode(email.trim());
      setWait(RESEND_S);
      setNotice('A new code is on its way.');
    }, 'resend');

  const forgot = () =>
    attempt(async () => {
      const { error: failed } = await authClient.emailOtp.requestPasswordReset({
        email: email.trim(),
      });
      if (failed) throw failed;
      go('reset', `We sent a code to ${email.trim()}.`);
    });

  const reset = () =>
    attempt(async () => {
      const { error: failed } = await authClient.emailOtp.resetPassword({
        email: email.trim(),
        otp: code,
        password,
      });
      if (failed) throw failed;
      setPassword('');
      go('sign-in', 'Your password is changed. Sign in with it.');
    });

  const pending = busy !== null;
  const band = layout === 'band';
  const signingIn = step === 'sign-in' || step === 'sign-up';
  // Email first: the email alone until Continue, then the rest of the form.
  const asking = signingIn && emailOnly;
  const label = labels === 'hidden' ? 'sr-only' : undefined;
  const field = cn(
    'h-11 rounded-(--button-radius,var(--radius-lg)) px-4',
    band && 'h-14 border-none bg-muted'
  );
  const googleButton = (
    <Button
      type="button"
      variant="outline"
      size="xl"
      loading={busy === 'google'}
      disabled={pending}
      onClick={() => void withGoogle()}
    >
      {busy === 'google' ? null : <GoogleMark className="size-4" />}
      {band && step === 'sign-up' ? 'Join with Google' : 'Continue with Google'}
    </Button>
  );
  const divider = (
    <div className="flex items-center gap-3 text-xs text-muted-foreground">
      <span className="h-px flex-1 bg-border" />
      or
      <span className="h-px flex-1 bg-border" />
    </div>
  );
  const googleBlock = signingIn ? (
    <div className="flex flex-col gap-4">
      {google === 'first' ? googleButton : divider}
      {google === 'first' ? divider : googleButton}
    </div>
  ) : null;
  // Before the first button that signs someone up: Google's when it comes first, else the form's.
  // After a sign-in that asked for a code (an account never confirmed), that code is its sign-up:
  // the box stands above Confirm there.
  const consent = (
    <MarketingConsent
      value={marketing}
      onChange={setMarketing}
      disabled={pending}
    />
  );
  const consentFirst = step === 'sign-up' && google === 'first';
  const consentInForm =
    (!band && step === 'sign-up' && google === 'last') ||
    (step === 'code' && !fromSignUp);

  const headingClass = cn(
    'font-heading text-2xl font-semibold tracking-tight',
    headingClassName
  );
  const heading = {
    'sign-in': title ?? 'Sign in',
    'sign-up': signUpTitle ?? title ?? 'Sign up',
    code: 'Check your email',
    forgot: 'Reset your password',
    reset: 'Choose a new password',
  }[step];

  const details = (
    <div
      className={cn(
        'flex flex-col gap-1',
        band && signingIn && !notice && 'sr-only'
      )}
    >
      {inDialog ? (
        <DialogTitle className={headingClass}>{heading}</DialogTitle>
      ) : band ? (
        <h2 className="text-base font-medium">{heading}</h2>
      ) : (
        <h1 className={headingClass}>{heading}</h1>
      )}
      {signingIn && description ? (
        <p className="text-sm text-muted-foreground">{description}</p>
      ) : null}
      {step === 'code' ? (
        <p className="text-sm text-muted-foreground">
          Enter the 6-digit code we sent to <strong>{email.trim()}</strong>.
        </p>
      ) : null}
      {notice ? (
        <p className="text-sm text-muted-foreground">{notice}</p>
      ) : null}
    </div>
  );
  const fields = (
    <FieldGroup>
      {step === 'sign-up' && !asking ? (
        <Field>
          <FieldLabel htmlFor="auth-name" className={label}>
            Name
          </FieldLabel>
          <Input
            id="auth-name"
            className={field}
            autoComplete="name"
            placeholder={label && 'Name'}
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </Field>
      ) : null}
      {step !== 'code' &&
      step !== 'reset' &&
      !(band && step === 'sign-in' && !asking) ? (
        <Field>
          <FieldLabel htmlFor="auth-email" className={label}>
            Email
          </FieldLabel>
          <Input
            id="auth-email"
            className={field}
            type="email"
            autoComplete="email"
            placeholder={
              label &&
              (band && step === 'sign-in' ? 'or your email' : 'Email address')
            }
            readOnly={signingIn && entry === 'email-first' && !asking}
            onClick={() => {
              if (signingIn && entry === 'email-first') setEmailOnly(true);
            }}
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </Field>
      ) : null}
      {step === 'code' || step === 'reset' ? (
        <Field>
          <FieldLabel htmlFor="auth-code">Code</FieldLabel>
          <InputOTP
            id="auth-code"
            maxLength={6}
            pattern={REGEXP_ONLY_DIGITS}
            pasteTransformer={(pasted) => pasted.replace(/\D/g, '')}
            inputMode="numeric"
            autoComplete="one-time-code"
            ref={codeBox}
            value={code}
            onChange={setCode}
            onComplete={(otp: string) => {
              if (step === 'code') void confirm(otp);
            }}
          >
            <InputOTPGroup>
              {[0, 1, 2, 3, 4, 5].map((i) => (
                <InputOTPSlot key={i} index={i} />
              ))}
            </InputOTPGroup>
          </InputOTP>
          <FieldDescription>
            From the newest email; it works for a few minutes.
          </FieldDescription>
        </Field>
      ) : null}
      {(signingIn && !asking) || step === 'reset' ? (
        <Field>
          <FieldLabel htmlFor="auth-password" className={label}>
            {step === 'reset' ? 'New password' : 'Password'}
          </FieldLabel>
          <Input
            id="auth-password"
            className={field}
            ref={passwordBox}
            placeholder={
              label && (step === 'reset' ? 'New password' : 'Password')
            }
            type="password"
            autoComplete={
              step === 'sign-in' ? 'current-password' : 'new-password'
            }
            required
            minLength={step === 'sign-in' ? undefined : 8}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          {step === 'sign-in' && !band ? (
            <Button
              type="button"
              variant="link"
              className={cn(
                'h-auto self-end p-0',
                align === 'center' && 'self-center'
              )}
              disabled={pending}
              onClick={() => go('forgot')}
            >
              Forgot password?
            </Button>
          ) : null}
        </Field>
      ) : null}
      {consentInForm ? consent : null}
      {error ? <FieldError role="alert">{error}</FieldError> : null}
    </FieldGroup>
  );
  const submitLabel = asking
    ? 'Continue'
    : {
        'sign-in': 'Sign in',
        'sign-up': band ? 'Create an account' : 'Sign up',
        code: 'Confirm',
        forgot: 'Send a code',
        reset: 'Change password',
      }[step];
  const arrowSubmit = band && step === 'sign-in';
  const submitting = busy === 'form';
  const submitDisabled =
    pending || ((step === 'code' || step === 'reset') && code.length < 6);
  const back = !signingIn || !asking;
  return (
    <form
      className={cn(
        band
          ? 'calm-auth-form'
          : 'flex w-full max-w-sm flex-col gap-6 in-[[role=dialog]]:mx-auto',
        !band && align === 'center' && 'text-center',
        className
      )}
      onSubmit={(e) => {
        e.preventDefault();
        if (pending) return;
        if (asking) setEmailOnly(false);
        else if (step === 'sign-in') void signIn();
        else if (step === 'sign-up') void signUp();
        else if (step === 'code') void confirm();
        else if (step === 'forgot') void forgot();
        else void reset();
      }}
    >
      {band ? (
        <>
          <div className="min-w-0">
            {handoffPrompt ? (
              <p
                className="mb-1 max-w-md truncate text-sm text-muted-foreground"
                title={handoffPrompt}
              >
                Sign in to make: <em>{handoffPrompt}</em>
              </p>
            ) : null}
            {back ? (
              <Button
                size="xl"
                variant="ghost"
                disabled={pending}
                onClick={() =>
                  go(
                    step === 'sign-up' || (step === 'code' && fromSignUp)
                      ? 'sign-up'
                      : 'sign-in'
                  )
                }
              >
                <ArrowLeft />{' '}
                <span className="truncate">
                  {step === 'sign-in' ? email : 'Back'}
                </span>
              </Button>
            ) : (
              <div className="flex flex-wrap items-center gap-x-2 text-muted-foreground">
                {step === 'sign-in' ? 'New here?' : null}
                <Button
                  size="xl"
                  variant="link"
                  className="text-foreground underline"
                  disabled={pending}
                  onClick={() => go(step === 'sign-in' ? 'sign-up' : 'sign-in')}
                >
                  {step === 'sign-in'
                    ? 'Create an account'
                    : 'I have an account'}
                </Button>
              </div>
            )}
          </div>
          <div className="min-w-0">
            {details}
            {step === 'sign-up' && asking ? (
              <div className="flex flex-col gap-3">
                {consent}
                <div className="flex flex-wrap items-center gap-3">
                  {googleButton}
                  <Button
                    size="xl"
                    variant="secondary"
                    disabled={pending}
                    onClick={() => setEmailOnly(false)}
                  >
                    Use my email
                  </Button>
                </div>
                {error ? <FieldError role="alert">{error}</FieldError> : null}
              </div>
            ) : (
              <div className="flex flex-col gap-3">
                <div className="flex flex-col items-stretch gap-3 sm:flex-row sm:items-start">
                  {step === 'sign-in' && asking ? googleButton : null}
                  {step === 'sign-in' && !asking ? (
                    <Button
                      size="xl"
                      variant="ghost"
                      disabled={pending}
                      onClick={() => go('forgot')}
                    >
                      Forgot it?
                    </Button>
                  ) : null}
                  <div
                    className={cn(
                      'relative min-w-0 flex-1',
                      arrowSubmit && 'calm-auth-arrow'
                    )}
                  >
                    {fields}
                    {arrowSubmit ? (
                      <Button
                        type="submit"
                        size="icon-lg"
                        aria-label={submitLabel}
                        className="absolute end-1.5 top-1.5"
                        loading={submitting}
                        disabled={submitDisabled}
                      >
                        <ArrowRight />
                      </Button>
                    ) : null}
                  </div>
                </div>
                {step === 'sign-up' ? consent : null}
                {!arrowSubmit ? (
                  <Button
                    type="submit"
                    size="xl"
                    loading={submitting}
                    disabled={submitDisabled}
                  >
                    {submitLabel}
                  </Button>
                ) : null}
                {step === 'code' ? (
                  <Button
                    size="xl"
                    variant="link"
                    disabled={pending || wait > 0}
                    onClick={() => void resend()}
                  >
                    {busy === 'resend'
                      ? 'Sending…'
                      : wait > 0
                        ? `Send a new code (${wait}s)`
                        : 'Send a new code'}
                  </Button>
                ) : null}
              </div>
            )}
          </div>
        </>
      ) : (
        <>
          {details}
          {consentFirst ? consent : null}
          {google === 'first' ? googleBlock : null}
          {fields}
          <div className="flex flex-col gap-3">
            <Button
              type="submit"
              size="xl"
              loading={submitting}
              disabled={submitDisabled}
            >
              {submitLabel}
            </Button>
            {google === 'last' ? googleBlock : null}
            {step === 'code' ? (
              <div
                className={cn(
                  'flex flex-wrap items-center gap-2 text-sm',
                  align === 'center'
                    ? 'justify-center gap-x-4'
                    : 'justify-between'
                )}
              >
                <Button
                  type="button"
                  variant="link"
                  className="h-auto p-0"
                  disabled={pending || wait > 0}
                  onClick={() => void resend()}
                >
                  {busy === 'resend'
                    ? 'Sending…'
                    : wait > 0
                      ? `Send a new code (${wait}s)`
                      : 'Send a new code'}
                </Button>
                <Button
                  type="button"
                  variant="link"
                  className="h-auto p-0"
                  disabled={pending}
                  onClick={() => go(fromSignUp ? 'sign-up' : 'sign-in')}
                >
                  Use another email
                </Button>
              </div>
            ) : null}
            {signingIn ? (
              <p
                className={cn(
                  'text-sm text-muted-foreground',
                  align === 'center' && 'text-center'
                )}
              >
                {step === 'sign-in' ? 'New here? ' : null}
                <Button
                  type="button"
                  variant="link"
                  className="h-auto p-0"
                  disabled={pending}
                  onClick={() => go(step === 'sign-in' ? 'sign-up' : 'sign-in')}
                >
                  {step === 'sign-in'
                    ? 'Create an account'
                    : 'I have an account'}
                </Button>
                {aside ? (
                  <>
                    <span aria-hidden="true" className="mx-2">
                      ·
                    </span>
                    {aside}
                  </>
                ) : null}
              </p>
            ) : null}
            {step === 'forgot' || step === 'reset' ? (
              <Button
                type="button"
                variant="link"
                className="h-auto p-0"
                disabled={pending}
                onClick={() => go('sign-in')}
              >
                Back to sign in
              </Button>
            ) : null}
          </div>
        </>
      )}
    </form>
  );
}
