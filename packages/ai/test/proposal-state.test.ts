import { describe, expect, it } from "vitest";

import { STORED_STATUSES, localHref, proposalState } from "../src/proposal-state";

const now = new Date("2026-11-30T12:00:00Z");
const open = "2026-11-30T12:10:00Z";
const past = "2026-11-30T11:50:00Z";

describe("proposalState", () => {
  const table = [
    ["pending", open, "pending", undefined],
    ["pending", past, "expired", /expired/],
    ["confirming", open, "confirming", /not known whether/],
    ["confirming", past, "unfinished", /not known whether/],
    ["confirmed", open, "done", /confirmed.*made/],
    ["confirmed", past, "done", /confirmed.*made/],
    ["failed", open, "failed", /could not be made/],
    ["failed", past, "failed", /could not be made/],
    ["cancelled", open, "cancelled", /cancelled/],
    ["cancelled", past, "cancelled", /cancelled/],
  ] as const;

  it.each(table)("maps %s expiring %s to the card %s", (status, expiresAt, card, outcome) => {
    const state = proposalState({ status, expiresAt }, now);

    expect(state.card).toBe(card);
    if (outcome) expect(state.outcome).toMatch(outcome);
    else expect(state.outcome).toBeUndefined();
  });

  it("has a case for every stored status", () => {
    expect(new Set(table.map(([status]) => status))).toEqual(new Set(STORED_STATUSES));
  });
});

describe("localHref", () => {
  it("keeps a path on this site", () => {
    expect(localHref("/o/acme/tickets/7")).toBe("/o/acme/tickets/7");
  });

  it.each([undefined, null, "", "https://evil.example/x", "//evil.example", "/\\evil.example"])(
    "rejects %s",
    (href) => {
      expect(localHref(href)).toBeNull();
    },
  );
});
