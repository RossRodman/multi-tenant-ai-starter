import type { BillingAccount } from "@repo/billing";

import { AccountCard } from "./account-card";
import type { BillingPage } from "./load-billing";
import { PortalButton } from "./portal-button";

export function PaymentMethodCard({
  slug,
  canManage,
  card,
  cardSummary,
}: {
  slug: string;
  canManage: boolean;
  card: BillingAccount["card"] | undefined;
  cardSummary: BillingPage["cardSummary"];
}) {
  return (
    <AccountCard id="payment-method" title="Payment method">
      {card ? (
        <div className="flex flex-col gap-0.5 text-sm">
          <span className="font-semibold">{cardSummary}</span>
          <span className="text-muted-foreground">
            Expires {String(card.expMonth).padStart(2, "0")}/{String(card.expYear).slice(-2)}
          </span>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">No payment method on file.</p>
      )}
      {canManage ? (
        <PortalButton slug={slug} intent={{ kind: "payment_method" }}>
          Update payment method
        </PortalButton>
      ) : null}
    </AccountCard>
  );
}
