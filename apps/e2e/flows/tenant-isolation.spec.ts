import { expect, test } from "@playwright/test";

import { signIn, useSeed } from "../src/browser";
import { PASSWORD } from "../src/seed";

const seed = useSeed();

test("a member of one organization cannot see another one", async ({ page }) => {
  const ownerA = await seed.user("owner-a", "Owner A");
  const ownerB = await seed.user("owner-b", "Owner B");
  const a = await seed.organization(ownerA, "Alpha Works");
  const b = await seed.organization(ownerB, "Beta Labs");
  const secret = `Alpha payroll export ${a.slug}`;
  await seed.ticket(ownerA, a.id, secret, "Only Alpha members may read this.");
  await seed.ticket(ownerB, b.id, "Beta onboarding checklist");

  await signIn(page, ownerB, PASSWORD);

  await page.goto(`/o/${b.slug}/tickets`);
  await expect(page.getByText("Beta onboarding checklist")).toBeVisible();

  const notFound = page.getByRole("heading", { name: "Organization not found" });
  const main = page.getByRole("main");

  await page.goto(`/o/${a.slug}`);
  await expect(notFound).toBeVisible();
  const foreign = await main.innerText();
  const foreignPages = [await page.content()];

  await page.goto(`/o/${a.slug}/tickets`);
  await expect(notFound).toBeVisible();
  foreignPages.push(await page.content());

  await page.goto(`/o/unknown-${a.slug}`);
  await expect(notFound).toBeVisible();
  expect(await main.innerText()).toBe(foreign);

  for (const html of foreignPages) {
    for (const text of [secret, a.name]) {
      expect(html).not.toContain(text);
    }
  }
});
