import type { BillingInterval } from "@repo/billing/plans";

import { formatDate } from "@/lib/format";
import { getAiUsage } from "@/server/ai/usage";
import { getBilling, loadBillingAccount } from "@/server/billing";
import { aiConfig, getServerEnv } from "@/server/env";
import type { CurrentOrganization } from "@/server/organizations";
import { getSupabase } from "@/server/supabase/client";

const brandLabel = (brand: string) => brand.charAt(0).toUpperCase() + brand.slice(1);

export async function loadBillingPage(organization: CurrentOrganization, configured: boolean) {
  const client = await getSupabase();
  const [billing, aiUsage, account] = await Promise.all([
    getBilling(client, organization.id),
    aiConfig(getServerEnv())
      ? getAiUsage(client, organization.id).catch((error: unknown) => {
          console.error("AI usage failed", {
            error: error instanceof Error ? error.message : "unknown",
          });
          return null;
        })
      : null,
    configured
      ? loadBillingAccount(organization.id).catch((error: unknown) => {
          console.error("Billing account failed", {
            error: error instanceof Error ? error.message : "unknown",
          });
          return undefined;
        })
      : null,
  ]);

  const { subscription, plan, seats } = billing;
  const interval = (subscription?.interval ?? null) as BillingInterval | null;
  const pastDue = subscription?.status === "past_due";
  const cancelling = subscription?.cancel_at_period_end === true;
  const failedInvoice = account?.invoices.find((invoice) => invoice.status === "open");
  const cardSummary = account?.card
    ? `${brandLabel(account.card.brand)} ending ${account.card.last4}`
    : null;
  const seatPercent =
    seats.limit === null ? 0 : Math.min(100, Math.round((seats.used / seats.limit) * 100));
  const subline = pastDue
    ? `Payment failed${failedInvoice ? ` on ${formatDate(failedInvoice.date)}` : ""} · we will retry automatically`
    : subscription?.current_period_end
      ? `${cancelling ? "Ends" : "Renews"} on ${formatDate(subscription.current_period_end)} · billed ${interval === "year" ? "yearly" : "monthly"}`
      : "No subscription. Upgrade to raise your limits.";

  return {
    plan,
    subscription,
    seats,
    interval,
    aiUsage,
    account,
    accountFailed: account === undefined,
    pastDue,
    cancelling,
    failedInvoice,
    cardSummary,
    seatPercent,
    subline,
  };
}

export type BillingPage = Awaited<ReturnType<typeof loadBillingPage>>;
