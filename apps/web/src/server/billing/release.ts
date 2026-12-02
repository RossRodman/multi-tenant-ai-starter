import "server-only";

import { cancelCustomerBilling } from "@repo/billing";

import { findCustomerId } from "./customer";
import { getStripe, isBillingConfigured } from "./stripe";

export type ReleaseResult =
  | { ok: true; customerId: string | null }
  | { ok: false; error: "billing_unavailable" | "stripe_failed" };

export async function releaseBilling(organizationId: string): Promise<ReleaseResult> {
  const customerId = await findCustomerId(organizationId);
  if (!customerId) return { ok: true, customerId: null };
  if (!isBillingConfigured()) return { ok: false, error: "billing_unavailable" };

  try {
    await cancelCustomerBilling({ stripe: getStripe(), customerId });
  } catch (error) {
    console.error("Could not cancel billing before deleting an organization", error);
    return { ok: false, error: "stripe_failed" };
  }
  return { ok: true, customerId };
}

export async function sweepBilling(customerId: string) {
  try {
    await cancelCustomerBilling({ stripe: getStripe(), customerId });
  } catch (error) {
    console.error("Could not sweep billing after deleting an organization", error);
  }
}
