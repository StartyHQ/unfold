import { Link } from '@tanstack/react-router';
import { cn } from 'cn';
import { ArrowUpRight, Check, Minus } from 'lucide-react';
import { useState } from 'react';
import { Button, buttonVariants } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { beginPlanCheckout } from '@/lib/design-plans.functions';
import { openStripePage } from '@/lib/open-stripe-page';
import {
  creditCosts,
  maxTeamSeats,
  minTeamSeats,
  pricingPlans,
  type BillingPeriod,
  type PaidPlan,
  type PlanId,
} from '@/lib/pricing-plans';
import { errorMessage } from '@/lib/public-error';

const cards = {
  free: {
    description: 'Try Unfold on a few screens.',
    note: 'About 5 new designs and 10 revisions',
    action: 'Start designing',
    features: [
      ['Web and App designs', true],
      ['Plan first and version history', true],
      ['Preview the top of your designs', true],
      ['Scrolling in design previews', false],
      ['Exports (HTML, React, PNG, JPG, SVG, PDF)', false],
    ],
  },
  pro: {
    description: 'For designers and founders shipping screens every week.',
    note: 'About 75 new designs and 200 revisions',
    action: 'Upgrade to Pro',
    features: [
      ['Web and App designs with version history', true],
      ['Scroll through full design previews', true],
      ['Export to HTML, React, PNG, JPG, SVG and PDF', true],
    ],
  },
  team: {
    description: 'For product and design teams that share a credit allowance.',
    note: 'Pooled across assigned seats',
    action: 'Start a team',
    features: [
      ['Everything in Pro', true],
      ['Assign seats to Unfold accounts', true],
      ['One subscription for all seats', true],
      ['Minimum 2 seats', true],
    ],
  },
} satisfies Record<
  PlanId,
  {
    description: string;
    note: string;
    action: string;
    features: [string, boolean][];
  }
>;

export function PricingCards({
  defaultPeriod,
  signedIn,
  currentPlan,
}: {
  defaultPeriod: BillingPeriod;
  signedIn: boolean;
  currentPlan?: PlanId | null;
}) {
  const [period, setPeriod] = useState(defaultPeriod);
  const [seatInput, setSeatInput] = useState(String(minTeamSeats));
  const [busy, setBusy] = useState<PaidPlan | null>(null);
  const [failure, setFailure] = useState<{ plan: PaidPlan; message: string }>();
  const seats = Number(seatInput);
  const validSeats =
    Number.isInteger(seats) && seats >= minTeamSeats && seats <= maxTeamSeats;

  async function choose(plan: PaidPlan) {
    setBusy(plan);
    setFailure(undefined);
    try {
      await openStripePage(() =>
        beginPlanCheckout({
          data: { plan, period, seats: plan === 'team' ? seats : 1 },
        })
      );
    } catch (error) {
      setFailure({ plan, message: errorMessage(error) });
    } finally {
      setBusy(null);
    }
  }

  return (
    <section
      className="sl-wrap sl-pricing"
      id="pricing"
      aria-labelledby="pricing-title"
    >
      <div className="ul-pricing-head">
        <div>
          <h2 id="pricing-title">Pricing</h2>
          <p>Start free. Upgrade when you need full previews and exports.</p>
        </div>
        <div
          className="sl-billing"
          data-period={period}
          role="group"
          aria-label="Billing period"
        >
          <button
            type="button"
            aria-pressed={period === 'monthly'}
            onClick={() => setPeriod('monthly')}
          >
            Monthly
          </button>
          <button
            type="button"
            aria-pressed={period === 'yearly'}
            onClick={() => setPeriod('yearly')}
          >
            Yearly <small>Save 20%</small>
          </button>
        </div>
      </div>
      <div className="sl-plans">
        {(Object.keys(cards) as PlanId[]).map((id) => {
          const plan = pricingPlans[id];
          const card = cards[id];
          const price = plan[period];
          const yearly = period === 'yearly';
          const isTeam = id === 'team';
          const hasPaidPlan = currentPlan === 'pro' || currentPlan === 'team';
          const label =
            hasPaidPlan && id !== 'free'
              ? currentPlan === id
                ? 'Manage current plan'
                : 'Manage plan'
              : card.action;
          const ctaClass = cn(
            'w-full',
            id === 'pro'
              ? 'bg-ul-blue text-ul-on-blue hover:bg-ul-blue-hover'
              : 'border-ul-control bg-transparent text-ul-ink hover:bg-ul-soft hover:text-ul-ink'
          );
          return (
            <article
              key={id}
              className="sl-plan"
              data-featured={id === 'pro' ? '' : undefined}
              aria-labelledby={`plan-${id}`}
            >
              <div className="sl-plan-top">
                <h3 id={`plan-${id}`}>{plan.name}</h3>
                {id === 'pro' && (
                  <span className="sl-plan-badge">Most popular</span>
                )}
                {id === 'free' && currentPlan === 'free' && (
                  <span className="sl-plan-current">Your current plan</span>
                )}
              </div>
              <p className="sl-plan-desc">{card.description}</p>
              <div className="sl-plan-price">
                <span className="sl-plan-amount">${price}</span>
                <span className="sl-plan-per">
                  {isTeam ? '/ seat / month' : '/ month'}
                </span>
              </div>
              <p className="sl-plan-note">
                {id === 'free'
                  ? 'Free forever'
                  : yearly
                    ? `Billed $${price * 12}${isTeam ? ' per seat' : ''} yearly`
                    : 'Billed monthly'}
                {isTeam &&
                  !signedIn &&
                  ` · $${(price * (yearly ? 12 : 1) * minTeamSeats).toLocaleString('en-US')} / ${yearly ? 'year' : 'month'} for ${minTeamSeats}`}
              </p>
              <div className="sl-plan-credits">
                <b>
                  {plan.credits.toLocaleString('en-US')}{' '}
                  {isTeam ? 'credits per seat a month' : 'credits a month'}
                </b>
                <span>
                  {card.note}
                  {isTeam && !signedIn ? ' · 2 seats minimum' : ''}
                </span>
              </div>
              <div className="sl-plan-selection">
                {isTeam && !hasPaidPlan && signedIn ? (
                  <div className="sl-plan-seats">
                    <label htmlFor="pricing-seats">Seats</label>
                    <Input
                      id="pricing-seats"
                      type="number"
                      min={minTeamSeats}
                      max={maxTeamSeats}
                      value={seatInput}
                      aria-invalid={!validSeats}
                      aria-describedby="pricing-team-total"
                      onChange={(event) => setSeatInput(event.target.value)}
                    />
                    <span id="pricing-team-total" aria-live="polite">
                      {validSeats
                        ? `$${(price * (yearly ? 12 : 1) * seats).toLocaleString('en-US')} / ${yearly ? 'year' : 'month'} total`
                        : `Enter ${minTeamSeats}–${maxTeamSeats} seats.`}
                    </span>
                  </div>
                ) : null}
                {id === 'free' || hasPaidPlan || !signedIn ? (
                  <Link
                    to={
                      id === 'free'
                        ? '/studio'
                        : hasPaidPlan
                          ? '/my-plan'
                          : '/sign-in'
                    }
                    search={
                      id !== 'free' && !hasPaidPlan
                        ? { next: `/?billing=${period}#pricing` }
                        : undefined
                    }
                    className={cn(
                      buttonVariants({
                        size: 'xl',
                        variant: id === 'pro' ? 'default' : 'outline',
                      }),
                      ctaClass
                    )}
                  >
                    {label}
                    <ArrowUpRight aria-hidden="true" />
                  </Link>
                ) : (
                  <Button
                    size="xl"
                    variant={id === 'pro' ? 'default' : 'outline'}
                    className={ctaClass}
                    loading={busy === id}
                    disabled={
                      (busy !== null && busy !== id) || (isTeam && !validSeats)
                    }
                    onClick={() => void choose(id)}
                  >
                    {label}
                    <ArrowUpRight aria-hidden="true" />
                  </Button>
                )}
                {failure?.plan === id && (
                  <p role="alert" className="sl-plan-error">
                    {failure.message}
                  </p>
                )}
              </div>
              <ul className="sl-plan-list">
                {card.features.map(([feature, included]) => (
                  <li key={feature} data-off={included ? undefined : ''}>
                    {included ? (
                      <Check aria-hidden="true" />
                    ) : (
                      <Minus aria-hidden="true" />
                    )}
                    <span>
                      {feature}
                      {!included && (
                        <span className="sr-only"> (not included)</span>
                      )}
                    </span>
                  </li>
                ))}
              </ul>
            </article>
          );
        })}
      </div>
      <p className="sl-pricing-note">
        A prompt for a new design uses {creditCosts.design} credits. A revision
        or image request in an existing design uses {creditCosts.revision}.
        Credits reset each calendar month, including on yearly plans. All prices
        are in USD.
      </p>
    </section>
  );
}
