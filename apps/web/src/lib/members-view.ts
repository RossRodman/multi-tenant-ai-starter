import type { MembershipRole } from "@repo/db";

import { assignableRoles, canManage, canManageRole } from "./roles";

export type MembersTab = "members" | "invitations";

export const membersTab = (viewer: MembershipRole, param: string | undefined): MembersTab =>
  canManage(viewer) && param === "invitations" ? "invitations" : "members";

export const overSeatLimit = (memberCount: number, limit: number | null | undefined) =>
  limit != null && memberCount > limit;

export function memberRowAccess(
  viewer: { role: MembershipRole; userId: string },
  member: { role: MembershipRole; userId: string },
) {
  const isSelf = member.userId === viewer.userId;
  const editable = canManageRole(viewer.role, member.role);
  return {
    isSelf,
    showMenu: isSelf || editable,
    roles: editable ? assignableRoles(viewer.role).filter((role) => role !== member.role) : [],
  };
}

export function invitationRowState(
  viewer: MembershipRole,
  invitation: { role: MembershipRole; expiresAt: string },
  now: Date,
) {
  return {
    manageable: canManageRole(viewer, invitation.role),
    expired: new Date(invitation.expiresAt) < now,
  };
}
