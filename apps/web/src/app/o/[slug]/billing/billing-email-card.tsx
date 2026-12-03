import { AccountCard } from "./account-card";
import { PortalButton } from "./portal-button";

export function BillingEmailCard({
  slug,
  canManage,
  email,
}: {
  slug: string;
  canManage: boolean;
  email: string | null | undefined;
}) {
  return (
    <AccountCard id="billing-email" title="Billing email">
      {email ? (
        <div className="flex flex-col gap-0.5 text-sm">
          <span className="font-semibold break-all">{email}</span>
          <span className="text-muted-foreground">Invoices and receipts are sent here.</span>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">No billing email yet.</p>
      )}
      {canManage ? (
        <PortalButton slug={slug} intent={{ kind: "manage" }}>
          Change email
        </PortalButton>
      ) : null}
    </AccountCard>
  );
}
