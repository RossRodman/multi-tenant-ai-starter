import "server-only";

import type { Client } from "@repo/db";

import type { AiUsage } from "@/lib/assistant-usage";

const LIMIT_REACHED = "AL001";

export type Reservation = { ok: true; left: number } | { ok: false; error: "limit" | "unknown" };

export async function reserveAiMessage(
  client: Client,
  organizationId: string,
): Promise<Reservation> {
  const { data, error } = await client.rpc("reserve_ai_message", {
    organization_id: organizationId,
  });
  if (error) {
    if (error.code === LIMIT_REACHED) return { ok: false, error: "limit" };
    console.error("Could not reserve an AI message", { code: error.code, message: error.message });
    return { ok: false, error: "unknown" };
  }
  return { ok: true, left: data };
}

export async function getAiUsage(client: Client, organizationId: string): Promise<AiUsage | null> {
  const { data, error } = await client.rpc("ai_usage_for", { organization_id: organizationId });
  if (error) throw new Error("Could not load the AI usage", { cause: error });
  const row = data[0];
  if (!row) return null;
  const [year = 0, month = 1] = row.period.split("-").map(Number);
  return {
    used: row.used,
    limit: row.message_limit,
    resetsOn: new Date(Date.UTC(year, month, 1)),
  };
}
