export type BillingPeriod = 'monthly' | 'yearly';
export const currency = 'usd';
export const minTeamSeats = 2;
export const maxTeamSeats = 100;
export const creditCosts = {
  design: 4,
  revision: 1,
  deckSlide: 1,
  deckImages: 1,
  campaignImage: 1,
  campaignVideo: 10,
};

export function planReturnPath(next?: string) {
  return next &&
    (/^\/\?billing=(monthly|yearly)#pricing$/.test(next) ||
      /^\/my-plan(?:\?session_id=cs_[a-zA-Z0-9_]{1,220})?$/.test(next) ||
      /^\/studio\/design\/[a-zA-Z0-9_-]{1,64}$/.test(next))
    ? next
    : '/studio';
}

export const pricingPlans = {
  free: { name: 'Free', credits: 30, monthly: 0, yearly: 0 },
  pro: { name: 'Pro', credits: 500, monthly: 20, yearly: 16 },
  team: { name: 'Team', credits: 1200, monthly: 40, yearly: 32 },
} as const;

export type PlanId = keyof typeof pricingPlans;
export type PaidPlan = Exclude<PlanId, 'free'>;

export function subscriptionKey(
  plan: PaidPlan,
  period: BillingPeriod,
  seats: number
) {
  return `${plan}-${period}-${seats}`;
}

export function readSubscriptionKey(
  key: string
): { plan: PaidPlan; period: BillingPeriod; seats: number } | null {
  const [plan, period, quantity] = key.split('-');
  const seats = Number(quantity);
  if (
    (plan !== 'pro' && plan !== 'team') ||
    (period !== 'monthly' && period !== 'yearly') ||
    !Number.isInteger(seats) ||
    key !== subscriptionKey(plan, period, seats) ||
    (plan === 'pro'
      ? seats !== 1
      : seats < minTeamSeats || seats > maxTeamSeats)
  )
    return null;
  return { plan, period, seats };
}
