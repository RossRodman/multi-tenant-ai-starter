import "server-only";

import type { Client } from "@repo/db";

import { accountDeleteLimiter } from "../rate-limit";

export interface DeletionBlocker {
  organization: { name: string; slug: string };
  memberCount: number;
}

const LAST_OWNER = "OW001";

export async function accountDeletionBlockers(
  client: Client,
  userId: string,
): Promise<DeletionBlocker[]> {
  const { data, error } = await client
    .from("memberships")
    .select("organization_id, user_id, role, organizations(name, slug)");
  if (error) throw new Error("Could not read memberships", { cause: error });

  const byOrganization = new Map<string, typeof data>();
  for (const row of data) {
    byOrganization.set(row.organization_id, [
      ...(byOrganization.get(row.organization_id) ?? []),
      row,
    ]);
  }

  return [...byOrganization.values()].flatMap((rows) => {
    const own = rows.find((row) => row.user_id === userId);
    const soleOwner =
      own?.role === "owner" && !rows.some((row) => row.role === "owner" && row.user_id !== userId);
    return own && soleOwner ? [{ organization: own.organizations, memberCount: rows.length }] : [];
  });
}

export async function deleteAccount(
  client: Client,
  user: { email: string },
  confirmation: string,
): Promise<
  | { ok: true }
  | { ok: false; error: "confirmation" | "rate_limited" | "owns_organizations" | "unknown" }
> {
  if (!accountDeleteLimiter.hit(user.email).ok) return { ok: false, error: "rate_limited" };
  if (confirmation.trim().toLowerCase() !== user.email.toLowerCase()) {
    return { ok: false, error: "confirmation" };
  }

  const { error } = await client.rpc("delete_account");
  if (error) {
    if (error.code === LAST_OWNER) return { ok: false, error: "owns_organizations" };
    console.error("Unexpected account error", { code: error.code, message: error.message });
    return { ok: false, error: "unknown" };
  }

  await client.auth.signOut({ scope: "local" });
  return { ok: true };
}
