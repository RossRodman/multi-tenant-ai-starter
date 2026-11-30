import { describe, expect, it } from "vitest";

import { usageNotice } from "../../src/lib/assistant-usage";

const used = (count: number, limit = 50) => ({ used: count, limit });

describe("usageNotice", () => {
  it("has no notice while messages are left, whatever the role", () => {
    expect(usageNotice(used(3), "free", "member")).toEqual({ left: 47, notice: null });
    expect(usageNotice(used(49), null, "owner")).toEqual({ left: 1, notice: null });
  });

  it("offers an owner the next plan at the limit", () => {
    expect(usageNotice(used(50), "free", "owner")).toEqual({
      left: 0,
      notice: { kind: "upgrade", next: "pro" },
    });
    expect(usageNotice(used(1000, 1000), "pro", "owner").notice).toEqual({
      kind: "upgrade",
      next: "team",
    });
  });

  it.each(["admin", "member"] as const)("tells a %s to ask an owner at the limit", (role) => {
    expect(usageNotice(used(50), "free", role).notice).toEqual({ kind: "ask_owner" });
  });

  it("shows only the reset date on the top plan", () => {
    for (const role of ["owner", "admin", "member"] as const) {
      expect(usageNotice(used(5000, 5000), "team", role).notice).toEqual({ kind: "reset" });
    }
  });

  it("never reports fewer than zero messages left", () => {
    expect(usageNotice(used(55), "free", "owner").left).toBe(0);
  });
});
