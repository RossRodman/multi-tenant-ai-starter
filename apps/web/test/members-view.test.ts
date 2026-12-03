import type { MembershipRole } from "@repo/db";
import { describe, expect, it } from "vitest";

import {
  invitationRowState,
  memberRowAccess,
  membersTab,
  overSeatLimit,
} from "../src/lib/members-view";
import { assignableRoles, canManage, canManageRole } from "../src/lib/roles";

const ROLES: MembershipRole[] = ["member", "admin", "owner"];

describe("role ladder", () => {
  it.each([
    ["owner", "owner", true],
    ["owner", "admin", true],
    ["owner", "member", true],
    ["admin", "owner", false],
    ["admin", "admin", true],
    ["admin", "member", true],
    ["member", "owner", false],
    ["member", "admin", false],
    ["member", "member", false],
  ] as const)("%s managing %s: %s", (viewer, target, expected) => {
    expect(canManageRole(viewer, target)).toBe(expected);
  });

  it("lets only owners and admins manage the organization", () => {
    expect(ROLES.map(canManage)).toEqual([false, true, true]);
  });

  it("lets only owners hand out the owner role", () => {
    expect(assignableRoles("owner")).toEqual(["member", "admin", "owner"]);
    expect(assignableRoles("admin")).toEqual(["member", "admin"]);
    expect(assignableRoles("member")).toEqual(["member", "admin"]);
  });
});

describe("membersTab", () => {
  it.each([
    ["owner", "invitations", "invitations"],
    ["admin", "invitations", "invitations"],
    ["member", "invitations", "members"],
    ["owner", undefined, "members"],
    ["owner", "unknown", "members"],
  ] as const)("%s with ?tab=%s opens %s", (role, param, expected) => {
    expect(membersTab(role, param)).toBe(expected);
  });
});

describe("overSeatLimit", () => {
  it("flags only more members than the limit", () => {
    expect(overSeatLimit(4, 3)).toBe(true);
    expect(overSeatLimit(3, 3)).toBe(false);
  });

  it("never flags an unlimited plan or a missing billing read", () => {
    expect(overSeatLimit(100, null)).toBe(false);
    expect(overSeatLimit(100, undefined)).toBe(false);
  });
});

describe("memberRowAccess", () => {
  const viewer = (role: MembershipRole) => ({ role, userId: "me" });
  const other = (role: MembershipRole) => ({ role, userId: "them" });

  it("lets an owner change anyone else to any other role", () => {
    expect(memberRowAccess(viewer("owner"), other("member"))).toEqual({
      isSelf: false,
      showMenu: true,
      roles: ["admin", "owner"],
    });
  });

  it("keeps an admin away from owners, whom only the owner may touch", () => {
    expect(memberRowAccess(viewer("admin"), other("owner"))).toEqual({
      isSelf: false,
      showMenu: false,
      roles: [],
    });
    expect(memberRowAccess(viewer("admin"), other("member")).roles).toEqual(["admin"]);
  });

  it("gives everyone a menu on their own row to leave, but only manageable roles to change", () => {
    expect(memberRowAccess(viewer("member"), { role: "member", userId: "me" })).toEqual({
      isSelf: true,
      showMenu: true,
      roles: [],
    });
    expect(memberRowAccess(viewer("admin"), { role: "admin", userId: "me" })).toEqual({
      isSelf: true,
      showMenu: true,
      roles: ["member"],
    });
  });

  it("shows a member nothing on other rows", () => {
    expect(memberRowAccess(viewer("member"), other("member")).showMenu).toBe(false);
  });
});

describe("invitationRowState", () => {
  const now = new Date("2026-11-30T12:00:00Z");
  const invitation = (role: MembershipRole, expiresAt: string) => ({ role, expiresAt });

  it("marks an invitation expired after its expiry and not before", () => {
    expect(
      invitationRowState("owner", invitation("member", "2026-11-29T00:00:00Z"), now).expired,
    ).toBe(true);
    expect(
      invitationRowState("owner", invitation("member", "2026-12-01T00:00:00Z"), now).expired,
    ).toBe(false);
  });

  it("lets an admin resend or revoke member and admin invitations but not owner ones", () => {
    const later = "2026-12-01T00:00:00Z";
    expect(invitationRowState("admin", invitation("owner", later), now).manageable).toBe(false);
    expect(invitationRowState("admin", invitation("admin", later), now).manageable).toBe(true);
    expect(invitationRowState("owner", invitation("owner", later), now).manageable).toBe(true);
  });
});
