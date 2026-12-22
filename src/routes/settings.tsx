import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from '@tanstack/react-query';
import { createFileRoute, Link, redirect } from '@tanstack/react-router';
import { ArrowLeft } from 'lucide-react';
import { useState } from 'react';
import { ConnectedAccounts } from '@/components/connected-accounts';
import { PrivacyChoices } from '@/components/privacy-choices';
import { Reveal } from '@/components/reveal';
import { CreditGuide } from '@/components/studio/credit-guide';
import { Button, buttonVariants } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from '@/components/ui/toast';
import { useSignInChange } from '@/hooks/use-sign-in-change';
import { authClient, authErrorMessage } from '@/lib/auth-client';
import {
  addPlanSeat,
  changePlanRenewal,
  confirmPlanCheckout,
  myPlanQuery,
  openPlanBilling,
  removePlanSeat,
} from '@/lib/design-plans.functions';
import { openStripePage } from '@/lib/open-stripe-page';
import { pricingPlans } from '@/lib/pricing-plans';
import { errorMessage } from '@/lib/public-error';
import { useThemeStore } from '@/stores/theme-store';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';

export const Route = createFileRoute('/settings')({
  validateSearch: (search): { session_id?: string } =>
    typeof search.session_id === 'string' &&
    /^cs_[a-zA-Z0-9_]{1,220}$/.test(search.session_id)
      ? { session_id: search.session_id }
      : {},
  loaderDeps: ({ search }) => ({ sessionId: search.session_id }),
  beforeLoad: ({ context, location }) => {
    if (!context.viewer)
      throw redirect({ to: '/sign-in', search: { next: location.href } });
  },
  loader: async ({ context, deps }) => {
    const confirmed = deps.sessionId
      ? await confirmPlanCheckout({ data: deps.sessionId })
      : null;
    if (confirmed)
      void context.queryClient.invalidateQueries({
        queryKey: ['design-access'],
      });
    await context.queryClient.fetchQuery({ ...myPlanQuery, staleTime: 0 });
    return { confirmed };
  },
  head: () => ({
    meta: [
      { title: 'Account | Unfold' },
      {
        name: 'description',
        content:
          'Check your Unfold plan, see how many design credits you have left this month, manage billing and assign seats on a Team subscription.',
      },
      { name: 'robots', content: 'noindex' },
    ],
  }),
  pendingComponent: () => (
    <PlanLayout>
      <Skeleton className="mb-4 h-12 w-36" />
      <Skeleton className="h-52 w-full rounded-2xl" />
    </PlanLayout>
  ),
  component: MyPlan,
});

function PlanLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="sight-studio calm-ui flex min-h-svh flex-col">
      <header className="mx-auto w-full max-w-7xl px-4 py-3 sm:px-8">
        <Link
          to="/studio"
          className="inline-flex min-h-11 items-center gap-2 text-sm text-muted-foreground hover:text-foreground"
          aria-label="Back to studio"
        >
          <ArrowLeft className="size-4" /> Account
        </Link>
      </header>
      <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-8 sm:px-8 sm:py-12">
        {children}
      </main>
      <footer className="mx-auto w-full max-w-2xl px-4 py-5 text-xs text-muted-foreground sm:px-8">
        AI can make mistakes. Review what you make before using it.
      </footer>
    </div>
  );
}

const dateLabel = (date: Date) =>
  new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    ...(date.getFullYear() !== new Date().getFullYear()
      ? { year: 'numeric' }
      : {}),
    timeZone: 'America/New_York',
  }).format(date);
const count = (number: number) => number.toLocaleString('en-US');

function MyPlan() {
  const { data } = useSuspenseQuery(myPlanQuery);
  const { confirmed } = Route.useLoaderData();
  const { viewer } = Route.useRouteContext();
  const client = useQueryClient();
  const theme = useThemeStore((state) => state.theme);
  const setTheme = useThemeStore((state) => state.setTheme);
  const signInChange = useSignInChange();
  const [signingOut, setSigningOut] = useState(false);
  const [email, setEmail] = useState('');
  const [portalBusy, setPortalBusy] = useState(false);
  const [failure, setFailure] = useState('');
  const manage = data.plan !== 'free' && !data.teamMember;
  const refresh = async (title: string) => {
    await Promise.all([
      client.invalidateQueries({ queryKey: ['my-plan'] }),
      client.invalidateQueries({ queryKey: ['design-access'] }),
    ]);
    toast.add({ title, type: 'success' });
  };
  const renewal = useMutation({
    mutationFn: (action: 'cancel' | 'resume') =>
      changePlanRenewal({ data: action }),
    onSuccess: (_, action) =>
      refresh(action === 'cancel' ? 'Renewal canceled' : 'Renewal restored'),
    onError: (error) => setFailure(errorMessage(error)),
  });
  const add = useMutation({
    mutationFn: (email: string) => addPlanSeat({ data: email }),
    onSuccess: async () => {
      setEmail('');
      await refresh('Seat assigned');
    },
    onError: (error) => setFailure(errorMessage(error)),
  });
  const remove = useMutation({
    mutationFn: (seat: number | null) => removePlanSeat({ data: { seat } }),
    onSuccess: (_, seat) =>
      refresh(seat === null ? 'You left the credit pool' : 'Seat removed'),
    onError: (error) => setFailure(errorMessage(error)),
  });
  async function portal() {
    setFailure('');
    setPortalBusy(true);
    try {
      await openStripePage(() => openPlanBilling());
    } catch (error) {
      setFailure(errorMessage(error));
    } finally {
      setPortalBusy(false);
    }
  }
  async function signOut() {
    setSigningOut(true);
    try {
      const result = await authClient.signOut();
      if (result.error) throw result.error;
      await signInChange('signed_out', '/');
    } catch (error) {
      setFailure(authErrorMessage(error));
    } finally {
      setSigningOut(false);
    }
  }

  return (
    <PlanLayout>
      <Reveal className="grid">
        <div className="mb-4 grid gap-3">
          <h1 className="calm-heading">{count(data.remaining)} credits left</h1>
          <meter
            aria-label="Credits left"
            min={0}
            max={Math.max(1, data.credits)}
            value={Math.max(0, Math.min(data.credits, data.remaining))}
            className="calm-meter w-full"
          />
          <p className="text-sm text-muted-foreground">
            {count(Math.max(0, data.credits - data.remaining))} used this month
            {data.plan === 'team' ? ', shared by your team' : ''}
          </p>
        </div>
        {confirmed === true && data.plan !== 'free' ? (
          <p role="status">
            Your {pricingPlans[data.plan].name} plan is active.
          </p>
        ) : null}
        {confirmed !== null && data.plan === 'free' ? (
          <p role="status">
            We haven’t confirmed a paid plan for this checkout yet. Refresh to
            check again.
          </p>
        ) : null}
        <dl className="mt-7 border-t">
          <AccountRow label="Name">{viewer?.name || '—'}</AccountRow>
          <AccountRow label="Email">{viewer?.email}</AccountRow>
        </dl>
        <details className="calm-account-section" id="plan">
          <summary className="calm-account-row">
            Plan <span>{pricingPlans[data.plan].name}</span>
          </summary>
          <div className="grid gap-3 px-3 pb-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              {data.period && (
                <span className="text-sm text-muted-foreground">
                  {data.period === 'yearly'
                    ? 'Yearly billing'
                    : 'Monthly billing'}
                  {data.plan === 'team' ? ` · ${data.seats} seats` : ''}
                </span>
              )}
            </div>
            {manage && (data.endsAt || data.renewsAt) && (
              <p className="text-sm text-muted-foreground">
                {data.endsAt
                  ? `Access ends ${dateLabel(data.endsAt)}.`
                  : data.renewsAt
                    ? `Renews ${dateLabel(data.renewsAt)}.`
                    : ''}
              </p>
            )}
            {manage && data.status === 'past_due' && (
              <p role="status">
                Your payment is past due. Update your payment method in Billing
                and invoices.
              </p>
            )}
            <Link
              to="/"
              hash="pricing"
              className={buttonVariants({ size: 'xl', variant: 'ghost' })}
            >
              Compare plans
            </Link>
          </div>
        </details>
        {data.plan === 'team' && (
          <details className="calm-account-section">
            <summary className="calm-account-row">
              Team{' '}
              <span>
                {data.teamMember ? 'Shared credits' : `${data.seats} seats`}
              </span>
            </summary>
            {data.teamMember ? (
              <Button
                variant="ghost"
                size="xl"
                loading={remove.isPending}
                onClick={() => {
                  setFailure('');
                  remove.mutate(null);
                }}
              >
                Leave credit pool
              </Button>
            ) : (
              <div className="grid gap-4 px-3 pb-4">
                <p className="text-sm text-muted-foreground">
                  {data.members.length + 1} of {data.seats} assigned, including
                  you. Seats share credits, not projects.
                </p>
                {data.members.length > 0 && (
                  <ul className="divide-y border-y">
                    {data.members.map(({ seat, email }) => (
                      <li
                        key={seat}
                        className="flex items-center justify-between gap-2 py-2 text-sm"
                      >
                        <span className="min-w-0 wrap-break-word">{email}</span>
                        <Button
                          variant="ghost"
                          size="xl"
                          loading={
                            remove.isPending && remove.variables === seat
                          }
                          disabled={
                            remove.isPending && remove.variables !== seat
                          }
                          aria-label={`Remove ${email}`}
                          onClick={() => {
                            setFailure('');
                            remove.mutate(seat);
                          }}
                        >
                          Remove
                        </Button>
                      </li>
                    ))}
                  </ul>
                )}
                {data.members.length + 1 < data.seats && (
                  <form
                    className="grid gap-2"
                    onSubmit={(event) => {
                      event.preventDefault();
                      setFailure('');
                      add.mutate(email.trim());
                    }}
                  >
                    <label htmlFor="seat-email" className="text-sm font-medium">
                      Teammate’s Unfold email
                    </label>
                    <div className="flex flex-wrap items-center gap-2">
                      <Input
                        id="seat-email"
                        type="email"
                        required
                        value={email}
                        onChange={(event) => setEmail(event.target.value)}
                        className="min-w-44 flex-1"
                      />
                      <Button size="xl" type="submit" loading={add.isPending}>
                        Assign seat
                      </Button>
                    </div>
                  </form>
                )}
              </div>
            )}
          </details>
        )}
        <div className="border-b py-4">
          <ConnectedAccounts />
        </div>
        <div className="calm-account-row flex-wrap">
          <span>Look</span>
          <div className="flex flex-wrap items-center gap-1">
            {(['dark', 'light', 'system'] as const).map((value) => (
              <Button
                key={value}
                size="xl"
                variant="ghost"
                className={
                  theme === value ? 'text-ring' : 'text-muted-foreground'
                }
                aria-pressed={theme === value}
                onClick={() => setTheme(value)}
              >
                {value === 'system'
                  ? 'Auto'
                  : value === 'dark'
                    ? 'Dark'
                    : 'Light'}
              </Button>
            ))}
          </div>
        </div>
        {manage && (
          <div className="calm-account-row">
            <span>Invoices</span>
            <Button
              size="xl"
              variant="ghost"
              loading={portalBusy}
              onClick={() => void portal()}
            >
              Open billing
            </Button>
          </div>
        )}
        <div className="calm-account-row">
          <span>What things cost</span>
          <CreditGuide />
        </div>
        <details className="calm-account-section">
          <summary className="calm-account-row">Shortcuts</summary>
          <dl className="grid gap-2 px-3 pb-4 text-sm text-muted-foreground">
            <AccountRow label="Send or start">{'Enter'}</AccountRow>
            <AccountRow label="Add a line">{'Shift + Enter'}</AccountRow>
            <AccountRow label="Show or hide editor chat">{'H'}</AccountRow>
            <AccountRow label="Fit design to canvas">{'Shift + 1'}</AccountRow>
          </dl>
        </details>
        <div className="calm-account-row">
          <PrivacyChoices className="min-h-11" />
        </div>
        <div className="mt-5 flex flex-wrap items-center gap-2">
          <Button
            variant="ghost"
            size="xl"
            loading={signingOut}
            onClick={() => void signOut()}
          >
            Sign out
          </Button>
          {manage &&
            (data.endsAt ? (
              <Button
                variant="ghost"
                size="xl"
                loading={renewal.isPending}
                onClick={() => {
                  setFailure('');
                  renewal.mutate('resume');
                }}
              >
                Keep my plan
              </Button>
            ) : (
              <AlertDialog>
                <AlertDialogTrigger
                  render={
                    <Button
                      variant="ghost"
                      size="xl"
                      loading={renewal.isPending}
                    />
                  }
                >
                  Cancel plan
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Cancel your plan?</AlertDialogTitle>
                    <AlertDialogDescription>
                      You’ll keep access until the end of this billing period.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Keep my plan</AlertDialogCancel>
                    <AlertDialogAction
                      onClick={() => {
                        setFailure('');
                        renewal.mutate('cancel');
                      }}
                    >
                      Cancel at renewal
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            ))}
        </div>
        {failure && (
          <p className="text-sm text-destructive" role="alert">
            {failure}
          </p>
        )}
      </Reveal>
    </PlanLayout>
  );
}

function AccountRow({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="calm-account-row">
      <dt>{label}</dt>
      <dd className="min-w-0 text-right wrap-anywhere text-muted-foreground">
        {children}
      </dd>
    </div>
  );
}
