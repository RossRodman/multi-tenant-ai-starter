import { describe, expect, it } from "vitest";

import { seatDemand, seatsBlocked } from "../src/app/o/[slug]/seat-hint";
import { liveInvitationEmails } from "../src/lib/billing";

const none = { pending: [], members: [] };

describe("seatDemand", () => {
  it("counts distinct typed addresses, ignoring blanks and case", () => {
    expect(seatDemand(["a@x.com", " A@x.com ", "", "b@x.com"], none)).toEqual({
      typed: 2,
      adds: 2,
    });
  });

  it("does not count an address that already holds a pending invitation", () => {
    const known = { pending: ["A@x.com"], members: [] };
    expect(seatDemand(["a@x.com", "b@x.com"], known)).toEqual({ typed: 2, adds: 1 });
    expect(seatDemand(["a@x.com"], known)).toEqual({ typed: 1, adds: 0 });
  });

  it("does not count an address that already belongs to a member", () => {
    const known = { pending: [], members: ["Member@x.com"] };
    expect(seatDemand(["member@x.com", "new@x.com"], known)).toEqual({ typed: 2, adds: 1 });
    expect(seatDemand(["member@x.com"], known)).toEqual({ typed: 1, adds: 0 });
  });
});

describe("seatsBlocked", () => {
  const full = { used: 3, limit: 3 };

  it("never blocks without a limit", () => {
    expect(seatsBlocked({ used: 99, limit: null }, { typed: 5, adds: 5 })).toBe(false);
  });

  it("blocks an empty form when the seats are full", () => {
    expect(seatsBlocked(full, { typed: 0, adds: 0 })).toBe(true);
  });

  it("blocks a new address at the limit", () => {
    expect(seatsBlocked(full, { typed: 1, adds: 1 })).toBe(true);
  });

  it("allows re-inviting a pending address at the limit, as the database does", () => {
    expect(seatsBlocked(full, { typed: 1, adds: 0 })).toBe(false);
  });

  it("blocks re-inviting a pending address once the organization is over its limit", () => {
    expect(seatsBlocked({ used: 4, limit: 3 }, { typed: 1, adds: 0 })).toBe(true);
  });

  it("blocks when the new addresses exceed the free seats", () => {
    expect(seatsBlocked({ used: 1, limit: 3 }, { typed: 3, adds: 3 })).toBe(true);
    expect(seatsBlocked({ used: 1, limit: 3 }, { typed: 2, adds: 2 })).toBe(false);
  });
});

describe("liveInvitationEmails", () => {
  it("leaves out expired invitations, which the seat trigger does not count", () => {
    const now = new Date("2026-11-30T12:00:00Z");
    expect(
      liveInvitationEmails(
        [
          { email: "live@x.com", expiresAt: "2026-12-01T00:00:00Z" },
          { email: "old@x.com", expiresAt: "2026-11-29T00:00:00Z" },
        ],
        now,
      ),
    ).toEqual(["live@x.com"]);
  });
});
