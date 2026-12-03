import { describe, expect, it } from "vitest";

import { groupConversations } from "../../src/lib/assistant-conversations";

const now = new Date("2026-11-30T12:00:00Z");
const at = (iso: string, id = iso) => ({ id, title: `Chat ${id}`, updatedAt: iso });

describe("groupConversations", () => {
  it("groups by day in the given time zone and labels each row", () => {
    const groups = groupConversations(
      [
        at("2026-11-30T10:24:00Z", "today"),
        at("2026-11-29T16:40:00Z", "yesterday"),
        at("2026-11-24T11:15:00Z", "week"),
        at("2026-11-12T09:00:00Z", "older"),
      ],
      now,
      "UTC",
    );

    expect(groups).toEqual([
      { label: "Today", items: [{ id: "today", title: "Chat today", time: "Today, 10:24" }] },
      {
        label: "Yesterday",
        items: [{ id: "yesterday", title: "Chat yesterday", time: "Yesterday, 16:40" }],
      },
      { label: "Last 7 days", items: [{ id: "week", title: "Chat week", time: "Tue, 11:15" }] },
      { label: "Older", items: [{ id: "older", title: "Chat older", time: "Nov 12" }] },
    ]);
  });

  it("keeps the order it was given within a group and omits empty groups", () => {
    const groups = groupConversations(
      [at("2026-11-30T11:00:00Z", "b"), at("2026-11-30T09:00:00Z", "a")],
      now,
      "UTC",
    );

    expect(groups).toHaveLength(1);
    expect(groups[0]?.items.map(({ id }) => id)).toEqual(["b", "a"]);
  });

  it("uses the time zone for the day boundary", () => {
    const late = at("2026-11-29T23:30:00Z", "late");

    expect(groupConversations([late], now, "UTC")[0]?.label).toBe("Yesterday");
    expect(groupConversations([late], now, "Asia/Tokyo")[0]?.label).toBe("Today");
    expect(groupConversations([late], now, "Asia/Tokyo")[0]?.items[0]?.time).toBe("Today, 08:30");
  });

  it("puts the day six days ago in the last 7 days and seven days ago in older", () => {
    expect(groupConversations([at("2026-11-24T12:00:00Z")], now, "UTC")[0]?.label).toBe(
      "Last 7 days",
    );
    expect(groupConversations([at("2026-11-23T12:00:00Z")], now, "UTC")[0]?.label).toBe("Older");
  });
});
