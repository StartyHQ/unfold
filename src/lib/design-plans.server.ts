import { and, asc, eq, gte, lt, lte, sql } from 'drizzle-orm';

import { users } from '@/db/auth-users';
import { designCreditUsage, designTeamSeats } from '@/db/schema';
import { currentSubscription } from '@/lib/billing.server';
import { db } from '@/lib/db.server';
import { pricingPlans, readSubscriptionKey } from '@/lib/pricing-plans';
import { PublicError } from '@/lib/public-error';

export async function designPlanFor(userId: string) {
  const own = await currentSubscription(userId);
  const plan = own && readSubscriptionKey(own.plan);
  if (own && plan)
    return { ...plan, poolId: userId, subscription: own, teamMember: false };

  const [assignment] = await db()
    .select()
    .from(designTeamSeats)
    .where(eq(designTeamSeats.memberId, userId))
    .limit(1);
  if (assignment) {
    const subscription = await currentSubscription(assignment.userId);
    const team = subscription && readSubscriptionKey(subscription.plan);
    if (team?.plan === 'team' && assignment.seat < team.seats)
      return {
        ...team,
        poolId: assignment.userId,
        subscription,
        teamMember: true,
      };
  }
  return {
    plan: 'free',
    period: null,
    seats: 1,
    poolId: userId,
    subscription: null,
    teamMember: false,
  } as const;
}

const creditMonth = () => new Date().toISOString().slice(0, 7);

async function creditBalance({
  plan,
  seats,
  poolId,
}: Awaited<ReturnType<typeof designPlanFor>>) {
  const credits = pricingPlans[plan].credits * seats;
  const month = creditMonth();
  const [usage] = await db()
    .select({ spent: designCreditUsage.spent })
    .from(designCreditUsage)
    .where(
      and(
        eq(designCreditUsage.userId, poolId),
        eq(designCreditUsage.month, month)
      )
    );
  return { credits, remaining: Math.max(0, credits - (usage?.spent ?? 0)) };
}

export async function designAccess(userId: string) {
  const access = await designPlanFor(userId);
  const { remaining } = await creditBalance(access);
  return { plan: access.plan, remaining };
}

export async function planSummary(userId: string) {
  const access = await designPlanFor(userId);
  const { plan, period, seats, subscription, teamMember } = access;
  const balance = await creditBalance(access);
  const members =
    plan === 'team' && !teamMember
      ? await db()
          .select({ seat: designTeamSeats.seat, email: users.email })
          .from(designTeamSeats)
          .innerJoin(users, eq(users.id, designTeamSeats.memberId))
          .where(
            and(
              eq(designTeamSeats.userId, userId),
              lt(designTeamSeats.seat, seats)
            )
          )
          .orderBy(asc(designTeamSeats.seat))
      : [];
  return {
    plan,
    period,
    seats,
    ...balance,
    teamMember,
    members,
    status: subscription?.status ?? null,
    endsAt: subscription?.endsAt ?? null,
    renewsAt: subscription?.currentPeriodEnd ?? null,
  };
}

export async function reserveDesignCredits(userId: string, cost: number) {
  const { plan, seats, poolId } = await designPlanFor(userId);
  const limit = pricingPlans[plan].credits * seats;
  const maxPreviouslySpent = limit - cost;
  const insufficient = () =>
    new PublicError(
      'You don’t have enough design credits this month. Check My plan for your allowance and options.'
    );
  if (maxPreviouslySpent < 0) throw insufficient();
  const month = creditMonth();
  const [charged] = await db()
    .insert(designCreditUsage)
    .values({ userId: poolId, month, spent: cost })
    .onConflictDoUpdate({
      target: [designCreditUsage.userId, designCreditUsage.month],
      set: { spent: sql`${designCreditUsage.spent} + ${cost}` },
      // Compare directly with the integer column so Postgres can type the value.
      setWhere: lte(designCreditUsage.spent, maxPreviouslySpent),
    })
    .returning({ spent: designCreditUsage.spent });
  if (!charged) throw insufficient();
  return async (amount = cost) => {
    if (!Number.isInteger(amount) || amount < 1 || amount > cost) return;
    await db()
      .update(designCreditUsage)
      .set({ spent: sql`${designCreditUsage.spent} - ${amount}` })
      .where(
        and(
          eq(designCreditUsage.userId, poolId),
          eq(designCreditUsage.month, month),
          gte(designCreditUsage.spent, amount)
        )
      );
  };
}

export async function assignDesignSeat(ownerId: string, email: string) {
  const own = await designPlanFor(ownerId);
  if (own.plan !== 'team' || own.teamMember)
    throw new PublicError('Only the Team plan buyer can assign seats.');
  const [member] = await db()
    .select({ id: users.id })
    .from(users)
    .where(eq(sql<string>`lower(${users.email})`, email.toLowerCase()))
    .limit(1);
  if (!member || member.id === ownerId)
    throw new PublicError(
      'Enter the email of another person with an Unfold account.'
    );
  if (await currentSubscription(member.id))
    throw new PublicError('This person already has a paid plan.');
  const existing = await db()
    .select({ seat: designTeamSeats.seat })
    .from(designTeamSeats)
    .where(eq(designTeamSeats.userId, ownerId));
  const occupied = new Set(existing.map(({ seat }) => seat));
  let seat = 1; // The purchaser fills seat zero.
  while (occupied.has(seat)) seat++;
  if (seat >= own.seats)
    throw new PublicError('All the seats on this plan are assigned.');
  const [saved] = await db()
    .insert(designTeamSeats)
    .values({ userId: ownerId, memberId: member.id, seat })
    .onConflictDoNothing()
    .returning({ seat: designTeamSeats.seat });
  if (!saved)
    throw new PublicError(
      'This seat could not be assigned. Refresh the seat list and try again.'
    );
}

export async function removeDesignSeat(userId: string, seat: number | null) {
  await db()
    .delete(designTeamSeats)
    .where(
      seat === null
        ? eq(designTeamSeats.memberId, userId)
        : and(
            eq(designTeamSeats.userId, userId),
            eq(designTeamSeats.seat, seat)
          )
    );
}
