import "server-only";

import type { Client, MembershipRole } from "@repo/db";

import { releaseBilling, sweepBilling } from "../billing";

export type DeleteOrganizationError =
  "forbidden" | "billing_unavailable" | "billing_failed" | "unknown";

export async function deleteOrganization(
  client: Client,
  organization: { id: string; slug: string; role: MembershipRole },
  confirmation: string,
): Promise<{ ok: true } | { ok: false; error: DeleteOrganizationError }> {
  if (organization.role !== "owner" || confirmation !== organization.slug) {
    return { ok: false, error: "forbidden" };
  }

  const released = await releaseBilling(organization.id);
  if (!released.ok) {
    return {
      ok: false,
      error: released.error === "stripe_failed" ? "billing_failed" : released.error,
    };
  }

  const { data, error } = await client
    .from("organizations")
    .delete()
    .eq("id", organization.id)
    .select("id");
  if (error) {
    console.error("Unexpected organization error", { code: error.code, message: error.message });
    return { ok: false, error: "unknown" };
  }
  if (data.length === 0) return { ok: false, error: "forbidden" };

  if (released.customerId) await sweepBilling(released.customerId);
  return { ok: true };
}
