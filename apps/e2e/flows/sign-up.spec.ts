import { expect, test } from "@playwright/test";

import { useSeed } from "../src/browser";
import { waitForLink } from "../src/mailpit";
import { PASSWORD, unique } from "../src/seed";

const seed = useSeed();

test("a new user signs up, confirms the email and creates an organization", async ({ page }) => {
  const email = `${unique("signup")}@example.com`;
  const organization = unique("Signup Co");
  const slug = unique("signup");

  await page.goto("/sign-up");
  await page.getByLabel("Full name").fill("Sam Rivera");
  await page.getByLabel("Work email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByText(`Check your email. We sent a link to ${email}.`)).toBeVisible();
  await seed.trackUser(email);

  await page.goto(await waitForLink(email, "/auth/confirm"));
  await expect(page.getByText(email)).toBeVisible();
  await page.getByRole("button", { name: "Continue" }).click();

  await expect(page.getByRole("heading", { name: "Create your organization" })).toBeVisible();
  await page.getByLabel("Organization name").fill(organization);
  await page.getByLabel("Workspace URL").fill(slug);
  await page.getByRole("button", { name: "Create organization" }).click();

  await expect(page.getByRole("heading", { name: "Invite your team" })).toBeVisible();
  await seed.trackOrganization(slug);
  await page.getByRole("link", { name: "Skip for now" }).click();

  await expect(page).toHaveURL(new RegExp(`/o/${slug}$`));
  await expect(page.getByRole("heading", { name: organization })).toBeVisible();
  await expect(page.getByText("You are Owner")).toBeVisible();
});
