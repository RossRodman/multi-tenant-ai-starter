import { describe, expect, it } from "vitest";

import type { StoredMessage, StoredProposal } from "../../src/server/ai/conversations";
import { transcriptFrom } from "../../src/server/ai/transcript";

const now = new Date("2026-11-30T12:00:00Z");
const later = "2026-11-30T12:10:00Z";
const earlier = "2026-11-30T11:50:00Z";

const user = (text: string): StoredMessage => ({
  message: { role: "user", content: text },
  activity: null,
});
const reply = (text: string): StoredMessage => ({
  message: { role: "assistant", content: [{ type: "text", text }] },
  activity: null,
});
const toolUse = (id: string, activity: StoredMessage["activity"] = null): StoredMessage => ({
  message: { role: "assistant", content: [{ type: "tool_use", id, name: "t", input: {} }] },
  activity,
});
const toolResult = (id: string): StoredMessage => ({
  message: {
    role: "user",
    content: [{ type: "tool_result", tool_use_id: id, content: "result" }],
  },
  activity: null,
});

const proposal = (overrides: Partial<StoredProposal> = {}): StoredProposal => ({
  id: "p1",
  toolUseId: "w1",
  summary: "Close it",
  fields: [],
  confirmLabel: "Close",
  status: "pending",
  href: null,
  expiresAt: later,
  ...overrides,
});

describe("transcriptFrom", () => {
  it("shows the user message, the chip with its rows, the card and the reply", () => {
    const rows = [{ title: "Printer", detail: "Open", href: "/o/acme/tickets/1" }];
    const stored = [
      user("Close the printer ticket"),
      toolUse("r1", { r1: { label: "Searched tickets", rows } }),
      toolResult("r1"),
      toolUse("w1"),
      toolResult("w1"),
      reply("I proposed closing it."),
    ];

    expect(transcriptFrom(stored, [proposal()], now)).toEqual([
      { kind: "user", text: "Close the printer ticket" },
      { kind: "activity", label: "Searched tickets" },
      { kind: "results", rows },
      {
        kind: "proposal",
        id: "p1",
        summary: "Close it",
        fields: [],
        confirmLabel: "Close",
        status: "pending",
        href: null,
      },
      { kind: "assistant", text: "I proposed closing it." },
    ]);
  });

  it("keeps tool results out of the transcript", () => {
    const items = transcriptFrom([user("q"), toolUse("r1"), toolResult("r1"), reply("a")], [], now);

    expect(items.map((item) => item.kind)).toEqual(["user", "assistant"]);
  });

  it.each([
    ["pending", earlier, "expired"],
    ["pending", later, "pending"],
    ["confirming", earlier, "unfinished"],
    ["confirming", later, "confirming"],
    ["confirmed", earlier, "done"],
    ["failed", later, "failed"],
    ["cancelled", later, "cancelled"],
  ] as const)("shows a %s proposal that expires %s as %s", (status, expiresAt, shown) => {
    const items = transcriptFrom(
      [user("q"), toolUse("w1")],
      [proposal({ status, expiresAt })],
      now,
    );

    expect(items.at(-1)).toMatchObject({ kind: "proposal", status: shown });
  });

  it("links a confirmed proposal only when its link stays in the app", () => {
    const link = (href: string) =>
      transcriptFrom([user("q"), toolUse("w1")], [proposal({ status: "confirmed", href })], now).at(
        -1,
      );

    expect(link("/o/acme/tickets/1")).toMatchObject({ href: "/o/acme/tickets/1" });
    for (const href of ["https://evil.example", "//evil.example", "/\\evil.example"]) {
      expect(link(href)).toMatchObject({ href: null });
    }
  });

  it("drops stored result rows that leave the app", () => {
    const rows = [
      { title: "ok", detail: "", href: "/o/acme/tickets/1" },
      { title: "bad", detail: "", href: "https://evil.example" },
    ];

    const items = transcriptFrom(
      [user("q"), toolUse("r1", { r1: { label: "Searched", rows } })],
      [],
      now,
    );

    expect(items.at(-1)).toEqual({ kind: "results", rows: [rows[0]] });
  });

  it("starts at a user message when the stored page was cut inside a turn", () => {
    const items = transcriptFrom(
      [reply("orphan"), toolUse("r1"), toolResult("r1"), user("q"), reply("a")],
      [],
      now,
    );

    expect(items).toEqual([
      { kind: "user", text: "q" },
      { kind: "assistant", text: "a" },
    ]);
  });

  it("shows nothing for a write tool call without a stored proposal", () => {
    expect(transcriptFrom([user("q"), toolUse("w9")], [], now)).toEqual([
      { kind: "user", text: "q" },
    ]);
  });
});
