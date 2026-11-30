import type Anthropic from "@anthropic-ai/sdk";
import { describe, expect, it, vi } from "vitest";

import { anthropicModel } from "../src";

function clientWith(stream: unknown) {
  const create = vi.fn(() => stream);
  return { client: { messages: { stream: create } } as unknown as Anthropic, create };
}

describe("anthropicModel", () => {
  it("leaves no unhandled rejection when the stream fails before final is awaited", async () => {
    const unhandled = vi.fn();
    process.on("unhandledRejection", unhandled);
    const failure = new Error("overloaded");
    const stream = {
      [Symbol.asyncIterator]: () => ({ next: () => Promise.reject(failure) }),
      finalMessage: () => Promise.reject(failure),
    };
    const { client } = clientWith(stream);

    const { text } = anthropicModel(client, { model: "m", effort: "low" }).stream({
      system: "s",
      messages: [],
      tools: [],
    });
    await expect(text[Symbol.asyncIterator]().next()).rejects.toThrow("overloaded");
    await new Promise((resolve) => setTimeout(resolve, 20));

    process.off("unhandledRejection", unhandled);
    expect(unhandled).not.toHaveBeenCalled();
  });

  it("passes the abort signal to the request", () => {
    const stream = {
      [Symbol.asyncIterator]: () => ({
        next: () => Promise.resolve({ done: true, value: undefined }),
      }),
      finalMessage: () => Promise.resolve({ content: [], stop_reason: "end_turn" }),
    };
    const { client, create } = clientWith(stream);
    const { signal } = new AbortController();

    anthropicModel(client, { model: "m", effort: "low" }).stream({
      system: "s",
      messages: [],
      tools: [],
      signal,
    });

    expect(create).toHaveBeenCalledWith(expect.anything(), { signal });
  });
});
