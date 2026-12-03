import { describe, expect, it } from "vitest";

import { daysLeftLabel } from "../src/lib/format";

const now = Date.parse("2026-11-27T10:00:00Z");
const hours = (n: number) => new Date(now + n * 3_600_000).toISOString();

describe("daysLeftLabel", () => {
  it.each([
    [3, "today"],
    [23, "today"],
    [30, "tomorrow"],
    [49, "in 2 days"],
    [7 * 24, "in 7 days"],
  ])("labels %i hours left as %s", (left, label) => {
    expect(daysLeftLabel(hours(left), now)).toBe(label);
  });
});
