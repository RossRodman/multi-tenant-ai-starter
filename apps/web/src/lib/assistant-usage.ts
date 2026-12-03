import { PAID_PLANS, planRank } from "@repo/billing/plans";
import type { PaidPlanId, PlanId } from "@repo/billing/plans";
import type { MembershipRole } from "@repo/db";

export interface AiUsage {
  used: number;
  limit: number;
  resetsOn: Date;
}

export type UsageNotice =
  { kind: "reset" } | { kind: "upgrade"; next: PaidPlanId } | { kind: "ask_owner" };

export function usageNotice(
  { used, limit }: Pick<AiUsage, "used" | "limit">,
  plan: PlanId | null,
  role: MembershipRole,
): { left: number; notice: UsageNotice | null } {
  const left = Math.max(0, limit - used);
  if (left > 0) return { left, notice: null };

  const next =
    plan === null ? undefined : PAID_PLANS.find((paid) => planRank(paid) > planRank(plan));
  if (next === undefined) return { left, notice: { kind: "reset" } };
  return { left, notice: role === "owner" ? { kind: "upgrade", next } : { kind: "ask_owner" } };
}
