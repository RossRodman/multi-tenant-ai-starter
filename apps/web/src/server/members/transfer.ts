import "server-only";

import type { Client, MembershipRole } from "@repo/db";

export type TransferResult =
  { ok: true } | { ok: false; error: "forbidden" | "not_member" | "partial" | "unknown" };

export async function transferOwnership(
  client: Client,
  organization: { id: string; role: MembershipRole },
  callerId: string,
  targetUserId: string,
): Promise<TransferResult> {
  if (organization.role !== "owner" || targetUserId === callerId) {
    return { ok: false, error: "forbidden" };
  }

  const { data: target, error: lookupError } = await client
    .from("memberships")
    .select("role")
    .eq("organization_id", organization.id)
    .eq("user_id", targetUserId)
    .maybeSingle();
  if (lookupError) return { ok: false, error: "unknown" };
  if (!target || target.role === "owner") return { ok: false, error: "not_member" };

  const promoted = await setRole(client, organization.id, targetUserId, "owner");
  if (!promoted) return { ok: false, error: "forbidden" };

  const demoted = await setRole(client, organization.id, callerId, "admin");
  return demoted ? { ok: true } : { ok: false, error: "partial" };
}

async function setRole(
  client: Client,
  organizationId: string,
  userId: string,
  role: MembershipRole,
) {
  const { data, error } = await client
    .from("memberships")
    .update({ role })
    .eq("organization_id", organizationId)
    .eq("user_id", userId)
    .select("user_id");
  return !error && data.length > 0;
}
