import { describe, expect, it } from "vitest";

import { contextWindow, historySize } from "../src";
import type { HistoryMessage } from "../src";

const ask = (text: string): HistoryMessage => ({ role: "user", content: text });
const answer = (text: string): HistoryMessage => ({
  role: "assistant",
  content: [{ type: "text", text }],
});
const propose = (id: string): HistoryMessage[] => [
  {
    role: "assistant",
    content: [{ type: "tool_use", id, name: "change", input: { id: "7" } }],
  },
  {
    role: "user",
    content: [{ type: "tool_result", tool_use_id: id, content: "awaiting confirmation" }],
  },
];

const none = () => undefined;

describe("contextWindow", () => {
  it("keeps everything that fits", () => {
    const stored = [ask("a"), answer("b"), ask("c"), answer("d")];

    expect(contextWindow(stored, { maxChars: 100, outcomeOf: none })).toEqual(stored);
  });

  it("keeps the latest whole turns and starts at a user text message", () => {
    const stored = [ask("aaaa"), answer("bbbb"), ask("cc"), ...propose("t1"), answer("dd")];

    const window = contextWindow(stored, {
      maxChars: historySize(stored.slice(2)),
      outcomeOf: none,
    });

    expect(window).toEqual(stored.slice(2));
    expect(window[0]).toEqual(ask("cc"));
  });

  it("never cuts inside a turn, so every tool_use keeps its tool_result", () => {
    const stored = [ask("first"), ...propose("t1"), answer("done"), ask("second"), answer("ok")];

    const window = contextWindow(stored, { maxChars: historySize(stored) - 1, outcomeOf: none });

    expect(window).toEqual([ask("second"), answer("ok")]);
  });

  it("drops a turn bigger than the cap and returns an empty window", () => {
    const stored = [ask("x".repeat(50)), answer("y".repeat(50))];

    expect(contextWindow(stored, { maxChars: 20, outcomeOf: none })).toEqual([]);
  });

  it("stops at the first turn that does not fit instead of skipping to an older one", () => {
    const stored = [ask("a"), answer("b"), ask("x".repeat(40)), answer("y"), ask("c"), answer("d")];

    const window = contextWindow(stored, { maxChars: 10, outcomeOf: none });

    expect(window).toEqual([ask("c"), answer("d")]);
  });

  it("ignores stored messages before the first user text message", () => {
    const stored = [answer("orphan"), ask("a"), answer("b")];

    expect(contextWindow(stored, { maxChars: 100, outcomeOf: none })).toEqual([
      ask("a"),
      answer("b"),
    ]);
  });

  it("replaces the tool_result of a proposal with the server's status text", () => {
    const stored = [ask("close it"), ...propose("t1"), answer("proposed")];

    const window = contextWindow(stored, {
      maxChars: 1000,
      outcomeOf: (id) => (id === "t1" ? "The user confirmed the change." : undefined),
    });

    expect(window[2]).toEqual({
      role: "user",
      content: [
        { type: "tool_result", tool_use_id: "t1", content: "The user confirmed the change." },
      ],
    });
    expect(stored[2]).toEqual(propose("t1")[1]);
  });

  it("leaves the tool_result of a read tool alone", () => {
    const stored = [ask("q"), ...propose("t9"), answer("a")];

    expect(contextWindow(stored, { maxChars: 1000, outcomeOf: none })).toEqual(stored);
  });

  it("measures the size after replacing the text", () => {
    const stored = [ask("q"), ...propose("t1"), answer("a")];
    const long = "z".repeat(500);

    expect(contextWindow(stored, { maxChars: 100, outcomeOf: () => long })).toEqual([]);
  });
});
