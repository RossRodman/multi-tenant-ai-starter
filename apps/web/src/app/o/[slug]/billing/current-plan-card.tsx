import { PLANS } from "@repo/billing/plans";

import { Card } from "@/components/card";
import { ExternalIcon } from "@/components/icons/external-icon";
import { Pill } from "@/components/pill";
import { formatDate } from "@/lib/format";

import type { BillingPage } from "./load-billing";
import { PortalButton } from "./portal-button";

export function CurrentPlanCard({
  slug,
  canManage,
  data,
}: {
  slug: string;
  canManage: boolean;
  data: BillingPage;
}) {
  const { plan, subscription, seats, aiUsage, pastDue, cancelling, seatPercent, subline } = data;

  return (
    <Card className="flex flex-col gap-4 p-6" aria-label="Current plan">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex flex-col gap-2">
          <div className="text-[13px] font-medium text-muted-foreground">Current plan</div>
          <div className="flex items-center gap-3">
            <span className="text-[1.625rem] font-bold tracking-tight">{PLANS[plan].name}</span>
            {pastDue ? (
              <Pill className="bg-warning-muted text-warning-muted-foreground">Past due</Pill>
            ) : cancelling && subscription?.current_period_end ? (
              <Pill className="bg-warning-muted text-warning-muted-foreground">
                Cancels on {formatDate(subscription.current_period_end)}
              </Pill>
            ) : subscription ? (
              <Pill className="bg-success-muted text-success-muted-foreground">
                {subscription.status === "trialing" ? "Trial" : "Active"}
              </Pill>
            ) : null}
          </div>
          <div className="text-sm text-muted-foreground">{subline}</div>
        </div>
        {canManage ? (
          <PortalButton slug={slug} intent={{ kind: "manage" }}>
            Manage in Stripe
            <ExternalIcon className="size-4" />
          </PortalButton>
        ) : null}
      </div>
      <div className="flex flex-col gap-2 border-t border-input pt-4">
        <div className="flex justify-between text-sm">
          <span className="font-semibold">Members</span>
          <span className="text-muted-foreground">
            {seats.limit === null
              ? `${String(seats.used)} used · unlimited`
              : `${String(seats.used)} of ${String(seats.limit)} used`}
          </span>
        </div>
        {seats.limit !== null ? (
          <div
            role="progressbar"
            aria-label="Members used"
            aria-valuemin={0}
            aria-valuemax={seats.limit}
            aria-valuenow={Math.min(seats.used, seats.limit)}
            className="h-2 overflow-hidden rounded bg-hover"
          >
            <div
              className="h-full rounded bg-primary"
              style={{ width: `${String(seatPercent)}%` }}
            />
          </div>
        ) : null}
      </div>
      {aiUsage ? (
        <div className="flex justify-between border-t border-input pt-4 text-sm">
          <span className="font-semibold">AI messages</span>
          <span className="text-muted-foreground">
            {aiUsage.used.toLocaleString("en")} / {aiUsage.limit.toLocaleString("en")} this month
          </span>
        </div>
      ) : null}
    </Card>
  );
}
