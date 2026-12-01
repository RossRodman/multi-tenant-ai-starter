import type { MembershipRole } from "@repo/db";

import { Pill } from "@/components/pill";
import { roleLabel } from "@/lib/roles";

const TONES: Record<MembershipRole, string> = {
  owner: "bg-accent text-accent-foreground",
  admin: "bg-success-muted text-success-muted-foreground",
  member: "bg-hover text-chip",
};

export function RolePill({ role }: { role: MembershipRole }) {
  return <Pill className={TONES[role]}>{roleLabel(role)}</Pill>;
}
