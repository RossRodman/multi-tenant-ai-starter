import { z } from "zod";

import { completeCheckout } from "@/server/billing";
import type { CurrentOrganization } from "@/server/organizations";

const sessionIdSchema = z.string().regex(/^cs_(test|live)_\w+$/);

export async function finishCheckout(sessionId: unknown, organization: CurrentOrganization) {
  const checkoutSession = sessionIdSchema.safeParse(sessionId);
  if (!checkoutSession.success) return;
  try {
    await completeCheckout(checkoutSession.data, organization);
  } catch (error) {
    console.error("Checkout return failed", {
      error: error instanceof Error ? error.message : "unknown",
    });
  }
}
