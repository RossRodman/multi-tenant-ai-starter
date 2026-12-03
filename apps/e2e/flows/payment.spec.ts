import { expect, test } from "@playwright/test";

import { signIn, useSeed } from "../src/browser";
import { env } from "../src/env";
import { PASSWORD } from "../src/seed";
import { startCheckout, stripeClient, subscribeWithTestCard } from "../src/stripe";

const seed = useSeed();

test.skip(
  env.stripeSecretKey === undefined,
  "Set a test STRIPE_SECRET_KEY (and run yarn stripe:seed) to run the payment flow.",
);

test("an owner upgrades to Pro and the larger seat limit applies", async ({ page, request }) => {
  const owner = await seed.user("payer", "Pat Payer");
  const organization = await seed.organization(owner, "Billing Co");
  await signIn(page, owner, PASSWORD);

  await page.goto(`/o/${organization.slug}/billing`);
  await expect(page.getByText("1 of 3 used")).toBeVisible();
  const customerId = await startCheckout(page, organization);

  try {
    await subscribeWithTestCard(request, organization, customerId);
    await page.goto(`/o/${organization.slug}/billing`);
    await expect(page.getByLabel("Current plan").getByText("Pro", { exact: true })).toBeVisible();
    await expect(page.getByText("1 of 10 used")).toBeVisible();
  } finally {
    await stripeClient().customers.del(customerId);
  }
});
