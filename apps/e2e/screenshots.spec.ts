import { resolve } from "node:path";
import { expect, test } from "@playwright/test";

import { signIn, useSeed } from "./src/browser";
import { env } from "./src/env";
import { PASSWORD } from "./src/seed";
import { startCheckout, stripeClient, subscribeWithTestCard } from "./src/stripe";

const OUT = resolve(import.meta.dirname, "../../docs/screenshots");
const seed = useSeed();

const shot = (name: string) => ({
  path: resolve(OUT, `${name}.png`),
  animations: "disabled" as const,
});

test("screenshots", async ({ page, browser }) => {
  test.setTimeout(180_000);

  const alex = await seed.user("alex", "Alex Morgan", "alex.morgan@acme.example");
  const priya = await seed.user("priya", "Priya Nair", "priya.nair@acme.example");
  const jon = await seed.user("jon", "Jon Becker", "jon.becker@acme.example");
  const mia = await seed.user("mia", "Mia Okafor", "mia.okafor@acme.example");

  const acme = await seed.organization(alex, "Acme Labs", "acme-labs");
  await seed.subscribe(acme.id, "pro");
  await seed.join(alex, acme, priya, "admin");
  await seed.join(alex, acme, jon, "member");
  await seed.join(alex, acme, mia, "member");
  await seed.organization(alex, "Northwind Studio", "northwind-studio");
  const sam = await seed.user("sam", "Sam Lee", "sam.lee@acme.example");
  const invitationId = await seed.invite(alex, acme, sam.email, "member");

  const tickets: [typeof alex, string, string][] = [
    [alex, "Invoices show the wrong currency for EU customers", "Reported by two accounts."],
    [priya, "Add CSV export to the members page", "Needed for quarterly access reviews."],
    [jon, "Password reset email lands in spam", "Seen with two providers."],
    [mia, "Dashboard is slow with more than 500 tickets", "Search takes about four seconds."],
    [priya, "Document the webhook retry behaviour", ""],
    [alex, "Rotate the staging API keys", ""],
  ];
  for (const [author, title, body] of tickets) await seed.ticket(author, acme.id, title, body);

  await signIn(page, alex, PASSWORD);
  await expect(page.getByRole("heading", { name: "Choose an organization" })).toBeVisible();
  await page.screenshot(shot("organizations"));

  await page.goto(`/o/${acme.slug}`);
  await expect(page.getByRole("heading", { name: "Acme Labs" })).toBeVisible();
  await page.screenshot(shot("overview"));

  await page.goto(`/o/${acme.slug}/members`);
  await expect(page.getByText("priya.nair@acme.example")).toBeVisible();
  await page.screenshot(shot("members"));

  await page.goto(`/o/${acme.slug}/settings`);
  await expect(page.getByRole("heading", { name: "Settings" })).toBeVisible();
  await page.screenshot(shot("settings"));

  await page.goto("/app/new");
  await page.getByLabel("Organization name").fill("Globex Corporation");
  await expect(page.getByLabel("Workspace URL")).toHaveValue("globex-corporation");
  await page.screenshot(shot("create-organization"));

  const invitee = await browser.newContext({ viewport: page.viewportSize() });
  const inviteePage = await invitee.newPage();
  await signIn(inviteePage, sam, PASSWORD);
  await inviteePage.goto(`/app/invitations/${invitationId}`);
  await expect(inviteePage.getByRole("button", { name: /Accept/ })).toBeVisible();
  await inviteePage.screenshot(shot("invitation"));
  await invitee.close();
});

test("billing screenshot", async ({ page, request }) => {
  test.skip(!env.stripeSecretKey, "billing screenshot skipped: set a test STRIPE_SECRET_KEY");
  test.setTimeout(120_000);

  const alex = await seed.user("alex", "Alex Morgan", "alex.morgan@acme.example");
  const acme = await seed.organization(alex, "Acme Labs", "acme-billing");
  await signIn(page, alex, PASSWORD);

  const customerId = await startCheckout(page, acme);
  try {
    await subscribeWithTestCard(request, acme, customerId);
    await page.goto(`/o/${acme.slug}/billing`);
    await expect(page.getByLabel("Current plan").getByText("Pro", { exact: true })).toBeVisible();
    await expect(page.getByText("Visa")).toBeVisible();
    await page.screenshot({ ...shot("billing"), fullPage: true });
  } finally {
    await stripeClient().customers.del(customerId);
  }
});
