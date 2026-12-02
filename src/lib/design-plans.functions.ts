import { queryOptions } from '@tanstack/react-query';
import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { trackServer } from '@/lib/analytics.server';
import { currentUser, requireUser } from '@/lib/auth.server';
import {
  billingPortal,
  cancelPlan,
  checkoutResult,
  resumePlan,
  startSubscription,
} from '@/lib/billing.server';
import {
  assignDesignSeat,
  designAccess,
  designPlanFor,
  planSummary,
  removeDesignSeat,
} from '@/lib/design-plans.server';
import { getCheckoutSession } from '@/lib/payments.server';
import {
  currency,
  maxTeamSeats,
  minTeamSeats,
  pricingPlans,
  subscriptionKey,
} from '@/lib/pricing-plans';
import { PublicError } from '@/lib/public-error';

export const beginPlanCheckout = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      plan: z.enum(['pro', 'team']),
      period: z.enum(['monthly', 'yearly']),
      seats: z.number().int().min(1).max(maxTeamSeats),
    })
  )
  .handler(async ({ data: { plan, period, seats } }) => {
    const user = await requireUser();
    if (plan === 'pro' ? seats !== 1 : seats < minTeamSeats)
      throw new PublicError('Team plans need at least two seats.');
    if ((await designPlanFor(user.id)).plan !== 'free')
      throw new PublicError(
        'You already have access to a paid plan. Open My plan to manage it.'
      );
    const yearly = period === 'yearly';
    const selected = pricingPlans[plan];
    const url = await startSubscription(
      {
        key: subscriptionKey(plan, period, seats),
        name:
          plan === 'team'
            ? `Unfold Team — ${seats} seats × $${selected[period] * (yearly ? 12 : 1)} per ${yearly ? 'year' : 'month'}`
            : 'Unfold Pro',
        unitAmount: selected[period] * (yearly ? 1200 : 100) * seats,
        currency,
        interval: yearly ? 'year' : 'month',
      },
      { success: '/my-plan', cancel: `/?billing=${period}&pricing=return` },
      { userId: user.id, email: user.email }
    );
    await trackServer(user.id, 'plan_checkout_started', {
      plan,
      period,
      seats,
    });
    return url;
  });

export const getDesignAccess = createServerFn({ method: 'GET' }).handler(
  async () => {
    const user = await currentUser();
    return user ? designAccess(user.id) : null;
  }
);

export const designAccessQuery = (userId: string) =>
  queryOptions({
    queryKey: ['design-access', userId],
    queryFn: () => getDesignAccess(),
    staleTime: 0,
  });

export const getMyPlan = createServerFn({ method: 'GET' }).handler(async () =>
  planSummary((await requireUser()).id)
);
export const myPlanQuery = queryOptions({
  queryKey: ['my-plan'],
  queryFn: () => getMyPlan(),
});

export const confirmPlanCheckout = createServerFn({ method: 'POST' })
  .validator(z.string().regex(/^cs_[a-zA-Z0-9_]{1,220}$/))
  .handler(async ({ data }) => {
    const user = await requireUser();
    const session = await getCheckoutSession(data).catch(() => null);
    if (
      !session ||
      session.mode !== 'subscription' ||
      session.client_reference_id !== user.id
    )
      return false;
    await checkoutResult(data);
    return session.status === 'complete' && session.payment_status !== 'unpaid';
  });

export const changePlanRenewal = createServerFn({ method: 'POST' })
  .validator(z.enum(['cancel', 'resume']))
  .handler(async ({ data }) => {
    const user = await requireUser();
    if (data === 'cancel') await cancelPlan(user.id);
    else await resumePlan(user.id);
  });

export const openPlanBilling = createServerFn({ method: 'POST' }).handler(
  async () => billingPortal((await requireUser()).id, '/my-plan')
);

export const addPlanSeat = createServerFn({ method: 'POST' })
  .validator(z.email().trim())
  .handler(async ({ data }) =>
    assignDesignSeat((await requireUser()).id, data)
  );

export const removePlanSeat = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      seat: z
        .number()
        .int()
        .min(1)
        .max(maxTeamSeats - 1)
        .nullable(),
    })
  )
  .handler(async ({ data }) =>
    removeDesignSeat((await requireUser()).id, data.seat)
  );
