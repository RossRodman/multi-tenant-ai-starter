import { test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { Seed } from "./seed";
import type { SeededUser } from "./seed";

export function useSeed() {
  const seed = new Seed();
  test.afterEach(async () => {
    await seed.dispose();
  });
  return seed;
}

export async function signIn(page: Page, user: SeededUser, password: string) {
  await page.goto("/sign-in");
  await page.getByLabel("Work email").fill(user.email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Log in" }).click();
  await page.waitForURL(/\/(app|o)(\/|$)/);
}
