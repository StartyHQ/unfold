import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from '@tanstack/react-query';
import { createFileRoute, Link, redirect } from '@tanstack/react-router';
import { useState } from 'react';
import { Logo } from '@/components/logo';
import { PrivacyChoices } from '@/components/privacy-choices';
import { Reveal } from '@/components/reveal';
import { AccountButton } from '@/components/studio/account-button';
import { CreditGuide } from '@/components/studio/credit-guide';
import { Button, buttonVariants } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from '@/components/ui/toast';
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

export const Route = createFileRoute('/my-plan')({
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
      { title: 'My plan | Unfold' },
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
    <div className="sight-studio flex min-h-svh flex-col bg-background text-foreground">
      <header className="border-b bg-card">
        <div className="mx-auto flex h-14 w-full max-w-7xl items-center justify-between gap-3 px-4 sm:px-8">
          <Link to="/" aria-label="Unfold home">
            <Logo />
          </Link>
          <div className="flex min-w-0 items-center gap-2">
            <CreditGuide />
            <div className="settings-account max-w-48 min-w-0">
              <AccountButton settingsTo="/settings" />
            </div>
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-8 sm:px-8 sm:py-12">
        {children}
      </main>
      <footer className="border-t bg-card">
        <div className="mx-auto flex w-full max-w-7xl items-center justify-between px-4 py-3 text-xs text-muted-foreground sm:px-8">
          <span>Unfold</span>
          <PrivacyChoices />
        </div>
      </footer>
    </div>
  );
}

const dateLabel = (date: Date) =>
  new Intl.DateTimeFormat('en-US', {
    dateStyle: 'medium',
    timeZone: 'America/New_York',
  }).format(date);
const count = (number: number) => number.toLocaleString('en-US');

function MyPlan() {
  const { data } = useSuspenseQuery(myPlanQuery);
  const { confirmed } = Route.useLoaderData();
  const client = useQueryClient();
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

  return (
    <PlanLayout>
      <Reveal className="grid gap-5">
        <Link
          to="/studio"
          className="w-fit text-sm text-muted-foreground hover:underline"
        >
          Back to studio
        </Link>
        <h1 className="font-heading text-3xl font-semibold tracking-tight">
          My plan
        </h1>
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
        <section
          className="grid gap-4 rounded-2xl border bg-card p-5 sm:p-6"
          aria-label="Plan details"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-heading text-2xl font-semibold">
              {pricingPlans[data.plan].name}
            </h2>
            {data.period && (
              <span className="text-sm text-muted-foreground">
                {data.period === 'yearly'
                  ? 'Yearly billing'
                  : 'Monthly billing'}
                {data.plan === 'team' ? ` · ${data.seats} seats` : ''}
              </span>
            )}
          </div>
          <p>
            <strong>{count(data.remaining)}</strong> of {count(data.credits)}{' '}
            {data.plan === 'team' ? 'pooled ' : ''}credits left this month.
          </p>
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
          <div className="flex flex-wrap items-center gap-2">
            {manage ? (
              <>
                <Button
                  size="lg"
                  loading={portalBusy}
                  onClick={() => void portal()}
                >
                  Billing and invoices
                </Button>
                <Button
                  size="lg"
                  variant="outline"
                  loading={renewal.isPending}
                  onClick={() => {
                    setFailure('');
                    renewal.mutate(data.endsAt ? 'resume' : 'cancel');
                  }}
                >
                  {data.endsAt ? 'Keep my plan' : 'Cancel at renewal'}
                </Button>
              </>
            ) : data.teamMember ? (
              <Button
                size="lg"
                variant="outline"
                loading={remove.isPending}
                onClick={() => {
                  setFailure('');
                  remove.mutate(null);
                }}
              >
                Leave credit pool
              </Button>
            ) : (
              <Link
                to="/"
                hash="pricing"
                className={buttonVariants({ size: 'lg' })}
              >
                Compare plans
              </Link>
            )}
          </div>
        </section>
        {data.plan === 'team' && manage && (
          <section
            className="grid gap-4 rounded-2xl border bg-card p-5 sm:p-6"
            aria-labelledby="team-seats-title"
          >
            <h2
              id="team-seats-title"
              className="font-heading text-xl font-semibold"
            >
              Team seats
            </h2>
            <p className="text-sm text-muted-foreground">
              {data.members.length + 1} of {data.seats} assigned, including you.
              Seats share credits, not projects.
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
                      size="sm"
                      loading={remove.isPending && remove.variables === seat}
                      disabled={remove.isPending && remove.variables !== seat}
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
                  <Button type="submit" loading={add.isPending}>
                    Assign seat
                  </Button>
                </div>
              </form>
            )}
          </section>
        )}
        {failure && (
          <p className="text-sm text-destructive" role="alert">
            {failure}
          </p>
        )}
      </Reveal>
    </PlanLayout>
  );
}
