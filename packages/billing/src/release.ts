import { expireOpenCheckoutSessions } from "./checkout";
import type { Stripe } from "./stripe";

const ENDED_STATUSES = new Set(["canceled", "incomplete_expired"]);

export async function cancelCustomerBilling({
  stripe,
  customerId,
}: {
  stripe: Stripe;
  customerId: string;
}) {
  const cancelling: Promise<unknown>[] = [];
  for await (const subscription of stripe.subscriptions.list({
    customer: customerId,
    status: "all",
    limit: 100,
  })) {
    if (!ENDED_STATUSES.has(subscription.status)) {
      cancelling.push(
        stripe.subscriptions.cancel(subscription.id, { invoice_now: false, prorate: false }),
      );
    }
  }
  await Promise.all(cancelling);
  await expireOpenCheckoutSessions({ stripe, customerId });
}
