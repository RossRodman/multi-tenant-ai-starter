import "server-only";

import type { Client } from "@repo/db";

import { displayNameSchema } from "../display-name";

export async function updateName(
  client: Client,
  name: string,
): Promise<{ ok: true; name: string } | { ok: false; error: "invalid_name" | "unknown" }> {
  const parsed = displayNameSchema.safeParse(name);
  if (!parsed.success) return { ok: false, error: "invalid_name" };

  const { error } = await client.auth.updateUser({ data: { name: parsed.data } });
  if (error) {
    console.error("Unexpected account error", { code: error.code, message: error.message });
    return { ok: false, error: "unknown" };
  }

  await client.auth.refreshSession();
  return { ok: true, name: parsed.data };
}
