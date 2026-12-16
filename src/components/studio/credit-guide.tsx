import { useQuery } from '@tanstack/react-query';
import { useRouteContext } from '@tanstack/react-router';
import { ChevronDown } from 'lucide-react';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/skeleton';
import { designAccessQuery } from '@/lib/design-plans.functions';
import { creditCosts, pricingPlans } from '@/lib/pricing-plans';
import { errorMessage } from '@/lib/public-error';

const count = (value: number) => value.toLocaleString('en-US');

export function CreditGuide() {
  const { viewer } = useRouteContext({ from: '__root__' });
  const balance = useQuery({
    ...designAccessQuery(viewer?.id ?? ''),
    enabled: Boolean(viewer),
  });
  if (!viewer) return null;

  const { data } = balance;
  const label = data
    ? `${count(data.remaining)}${data.plan === 'team' ? ' pooled' : ''} ${data.remaining === 1 ? 'credit' : 'credits'} left`
    : 'Credits';

  return (
    <Dialog
      onOpenChange={(open) => {
        if (open && !balance.isFetching) void balance.refetch();
      }}
    >
      <DialogTrigger
        render={<Button size="sm" variant="outline" className="shrink-0" />}
        aria-label={`${label} — open credit guide`}
      >
        {data ? (
          <span className="tabular-nums" aria-live="polite">
            {count(data.remaining)}{' '}
            {data.remaining === 1 ? 'credit' : 'credits'}
            <span className="hidden sm:inline"> left</span>
          </span>
        ) : (
          <>
            {balance.isPending ? <Skeleton className="h-3 w-4" /> : null}
            Credits
          </>
        )}
        <ChevronDown aria-hidden="true" className="max-sm:hidden" />
      </DialogTrigger>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto p-5 sm:max-w-md">
        <DialogHeader className="pr-8">
          <DialogTitle>Credit guide</DialogTitle>
          <DialogDescription aria-live="polite">
            {data ? (
              <>
                You have{' '}
                <strong className="text-popover-foreground tabular-nums">
                  {label}
                </strong>{' '}
                this month.
              </>
            ) : (
              'See what uses credits and how many each plan includes.'
            )}
          </DialogDescription>
        </DialogHeader>
        {balance.isError ? (
          <div className="flex flex-wrap items-center gap-2">
            <p role="status" className="text-muted-foreground">
              {data
                ? 'Couldn’t refresh your balance.'
                : errorMessage(balance.error)}
            </p>
            <Button
              variant="outline"
              size="sm"
              loading={balance.isFetching}
              onClick={() => void balance.refetch()}
            >
              Try again
            </Button>
          </div>
        ) : null}
        <section className="grid gap-2" aria-label="Credit costs">
          <h3 className="font-medium">What uses credits</h3>
          <dl className="divide-y border-y">
            <CreditRow
              label="New design"
              value={`${creditCosts.design} credits`}
            />
            <CreditRow
              label="Revision or image request in an existing design"
              value={`${creditCosts.revision} credit`}
            />
            <CreditRow label="Presentation outline" value="Free" />
            <CreditRow
              label="Generate a presentation"
              value={`${creditCosts.deckSlide} per slide · 4 minimum`}
            />
            <CreditRow
              label="AI images in a presentation"
              value={`${creditCosts.deckImages} credit per image`}
            />
            <CreditRow
              label="AI slide or notes revision, or new slide"
              value={`${creditCosts.revision} credit`}
            />
            <CreditRow
              label="AI whole-deck revision"
              value="1 credit per changed slide"
            />
            <CreditRow label="Campaign ideas and edits" value="Free" />
            <CreditRow
              label="Campaign image or cover"
              value={`${creditCosts.campaignImage} credit`}
            />
            <CreditRow
              label="Campaign video"
              value={`${creditCosts.campaignVideo} credits`}
            />
          </dl>
        </section>
        <section className="grid gap-2" aria-label="Monthly allowances">
          <h3 className="font-medium">Monthly allowances</h3>
          <dl className="divide-y border-y">
            <CreditRow
              label="Free"
              value={`${count(pricingPlans.free.credits)} credits`}
            />
            <CreditRow
              label="Pro"
              value={`${count(pricingPlans.pro.credits)} credits`}
            />
            <CreditRow
              label="Team"
              value={`${count(pricingPlans.team.credits)} credits per seat`}
            />
          </dl>
          <p className="text-muted-foreground">
            Team credits are pooled among assigned accounts.
          </p>
        </section>
        <p className="text-muted-foreground">
          Credits reset each calendar month, even on yearly plans. Unused
          credits don’t carry over.
        </p>
      </DialogContent>
    </Dialog>
  );
}

function CreditRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-2">
      <dt>{label}</dt>
      <dd className="shrink-0 text-right font-medium tabular-nums">{value}</dd>
    </div>
  );
}
