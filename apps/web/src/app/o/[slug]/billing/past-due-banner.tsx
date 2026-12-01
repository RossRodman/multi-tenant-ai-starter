import { formatDate } from "@/lib/format";

import type { BillingPage } from "./load-billing";
import { PortalButton } from "./portal-button";

export function PastDueBanner({
  slug,
  isOwner,
  canChange,
  cardSummary,
  failedInvoice,
}: {
  slug: string;
  isOwner: boolean;
  canChange: boolean;
  cardSummary: BillingPage["cardSummary"];
  failedInvoice: BillingPage["failedInvoice"];
}) {
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center gap-4 rounded-xl border border-destructive-border bg-destructive-muted px-5 py-4 text-destructive-muted-foreground"
    >
      <div className="flex-[1_1_20rem]">
        <div className="text-[15px] font-bold">Your last payment failed</div>
        <div className="mt-0.5 text-sm leading-normal">
          We could not charge {cardSummary ?? "your card"}
          {failedInvoice ? ` on ${formatDate(failedInvoice.date)}` : ""}.{" "}
          {isOwner
            ? "Update your payment method to keep your plan."
            : "Ask an owner to update the payment method to keep your plan."}{" "}
          Access continues while we retry.
        </div>
      </div>
      {canChange ? (
        <PortalButton slug={slug} intent={{ kind: "payment_method" }} variant="default">
          Update payment method
        </PortalButton>
      ) : null}
    </div>
  );
}
