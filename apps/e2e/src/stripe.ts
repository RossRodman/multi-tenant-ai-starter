import { expect } from "@playwright/test";
import type { APIRequestContext, Page } from "@playwright/test";
import Stripe from "stripe";

import { env } from "./env";
import type { SeededOrganization } from "./seed";

export function stripeClient() {
  if (!env.stripeSecretKey) throw new Error("STRIPE_SECRET_KEY is not set");
  return new Stripe(env.stripeSecretKey);
}

export async function startCheckout(page: Page, organization: SeededOrganization) {
  await page.goto(`/o/${organization.slug}/billing`);
  await page.getByRole("button", { name: "Upgrade" }).nth(0).click();
  await page.waitForURL(/^https:\/\/checkout\.stripe\.com\//);

  const sessionId = /cs_test_\w+/.exec(page.url())?.[0];
  if (!sessionId) throw new Error(`No Checkout session id in ${page.url()}`);
  const checkout = await stripeClient().checkout.sessions.retrieve(sessionId);
  if (typeof checkout.customer !== "string") {
    throw new Error("The Checkout session has no Stripe customer");
  }
  return checkout.customer;
}

export async function subscribeWithTestCard(
  request: APIRequestContext,
  organization: SeededOrganization,
  customerId: string,
) {
  const stripe = stripeClient();
  const paymentMethod = await stripe.paymentMethods.attach("pm_card_visa", {
    customer: customerId,
  });
  await stripe.customers.update(customerId, {
    invoice_settings: { default_payment_method: paymentMethod.id },
  });
  const { data: prices } = await stripe.prices.list({ lookup_keys: ["pro_monthly"], active: true });
  const price = prices[0];
  if (!price) throw new Error("No pro_monthly price. Run yarn stripe:seed.");
  const subscription = await stripe.subscriptions.create({
    customer: customerId,
    items: [{ price: price.id }],
    default_payment_method: paymentMethod.id,
    metadata: { organization_id: organization.id },
  });

  const payload = JSON.stringify({
    id: `evt_e2e_${crypto.randomUUID()}`,
    object: "event",
    type: "customer.subscription.created",
    data: { object: subscription },
  });
  const signature = stripe.webhooks.generateTestHeaderString({
    payload,
    secret: env.stripeWebhookSecret,
  });
  const delivered = await request.post("/api/stripe/webhook", {
    data: payload,
    headers: { "content-type": "application/json", "stripe-signature": signature },
  });
  expect(delivered.status()).toBe(200);
}
