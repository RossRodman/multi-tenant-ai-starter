import { describe, expect, it, vi } from "vitest";
import { z } from "zod";

import { ToolError, defineReadTool, defineWriteTool, runTurn } from "../src";
import type { AgentEvent, HistoryMessage, Tool } from "../src";
import type { ModelRequest } from "../src/model";
import { scriptedModel } from "../src/testing";

const ask: HistoryMessage[] = [{ role: "user", content: "hello" }];

async function collect(events: AsyncIterable<AgentEvent>) {
  const all: AgentEvent[] = [];
  for await (const event of events) all.push(event);
  return all;
}

function turn(model: ReturnType<typeof scriptedModel>, tools: Tool[], maxRounds = 6) {
  return collect(runTurn(model, { system: "system", history: ask, tools, maxRounds }));
}

const lookup = defineReadTool({
  name: "lookup",
  description: "Look something up",
  input: z.object({ q: z.string() }),
  run: ({ q }) => Promise.resolve({ data: { found: q }, label: `Looked up ${q}` }),
});

function requestAt(model: ReturnType<typeof scriptedModel>, index: number) {
  const request = model.requests[index];
  if (!request) throw new Error(`No request ${String(index)}`);
  return request;
}

const lastResults = (request: ModelRequest) => {
  const last = request.messages.at(-1);
  return Array.isArray(last?.content) ? last.content : [];
};

describe("runTurn", () => {
  it("streams text and finishes with the turn's messages", async () => {
    const model = scriptedModel([{ text: "Hi there" }]);

    const events = await turn(model, []);

    expect(events).toEqual([
      { type: "text", delta: "Hi there" },
      {
        type: "done",
        history: [{ role: "assistant", content: [{ type: "text", text: "Hi there" }] }],
      },
    ]);
  });

  it("runs a read tool and sends its wrapped result to the next request", async () => {
    const model = scriptedModel([
      { calls: [{ name: "lookup", input: { q: "billing" } }] },
      { text: "Done" },
    ]);

    const events = await turn(model, [lookup]);

    expect(events).toContainEqual({
      type: "tool",
      id: "toolu_1_0",
      name: "lookup",
      label: "Looked up billing",
    });
    const [result] = lastResults(requestAt(model, 1));
    expect(result).toMatchObject({ type: "tool_result" });
    expect(result).toHaveProperty(
      "content",
      JSON.stringify({ untrusted_data: { found: "billing" } }),
    );
  });

  it("turns a write tool into a proposal without applying it", async () => {
    const apply = vi.fn(() => Promise.resolve({}));
    const write = defineWriteTool({
      name: "change",
      description: "Change something",
      input: z.object({ id: z.string() }),
      propose: ({ id }) =>
        Promise.resolve({
          summary: `Change ${id}`,
          fields: [{ label: "Id", value: id }],
          confirmLabel: "Confirm",
        }),
      apply,
    });
    const model = scriptedModel([
      { calls: [{ name: "change", input: { id: "7" } }] },
      { text: "Proposed" },
    ]);

    const events = await turn(model, [write]);

    expect(apply).not.toHaveBeenCalled();
    expect(events).toContainEqual({
      type: "proposal",
      proposal: {
        toolUseId: "toolu_1_0",
        tool: "change",
        input: { id: "7" },
        summary: "Change 7",
        fields: [{ label: "Id", value: "7" }],
        confirmLabel: "Confirm",
      },
    });
    expect(events.at(-1)?.type).toBe("done");
  });

  it("loads once per proposal and keeps the old value of a field", async () => {
    const propose = vi.fn(() =>
      Promise.resolve({
        summary: "Close it",
        fields: [{ label: "Status", value: "Closed", from: "Open" }],
        confirmLabel: "Close ticket",
      }),
    );
    const write = defineWriteTool({
      name: "change",
      description: "Change something",
      input: z.object({ id: z.string() }),
      propose,
      apply: () => Promise.resolve({}),
    });
    const model = scriptedModel([
      { calls: [{ name: "change", input: { id: "7" } }] },
      { text: "Proposed" },
    ]);

    const events = await turn(model, [write]);

    expect(propose).toHaveBeenCalledTimes(1);
    expect(events).toContainEqual({
      type: "proposal",
      proposal: {
        toolUseId: "toolu_1_0",
        tool: "change",
        input: { id: "7" },
        summary: "Close it",
        fields: [{ label: "Status", value: "Closed", from: "Open" }],
        confirmLabel: "Close ticket",
      },
    });
  });

  it("sends the rows a read tool returns with the tool event", async () => {
    const search = defineReadTool({
      name: "search",
      description: "Search",
      input: z.object({ q: z.string() }),
      run: ({ q }) =>
        Promise.resolve({
          data: { hits: [{ id: "1", name: q }] },
          label: "Searched",
          rows: [{ title: q, detail: "open", href: "/t/1" }],
        }),
    });
    const model = scriptedModel([
      { calls: [{ name: "search", input: { q: "billing" } }] },
      { text: "Found it" },
    ]);

    const events = await turn(model, [search]);

    expect(events).toContainEqual({
      type: "tool",
      id: "toolu_1_0",
      name: "search",
      label: "Searched",
      rows: [{ title: "billing", detail: "open", href: "/t/1" }],
    });
  });

  it("answers a write tool whose propose fails with an error result and no proposal", async () => {
    const write = defineWriteTool({
      name: "change",
      description: "Change something",
      input: z.object({ id: z.string() }),
      propose: () => Promise.resolve(new ToolError("not_permitted")),
      apply: () => Promise.resolve({}),
    });
    const model = scriptedModel([
      { calls: [{ name: "change", input: { id: "7" } }] },
      { text: "Sorry" },
    ]);

    const events = await turn(model, [write]);

    expect(events.some((event) => event.type === "proposal")).toBe(false);
    expect(lastResults(requestAt(model, 1))[0]).toMatchObject({
      is_error: true,
      content: JSON.stringify({ error: "not_permitted" }),
    });
  });

  it("returns a tool error from a read tool as an error result", async () => {
    const missing = defineReadTool({
      name: "get",
      description: "Get",
      input: z.object({}),
      run: () => Promise.resolve(new ToolError("not_found")),
    });
    const model = scriptedModel([{ calls: [{ name: "get", input: {} }] }, { text: "None" }]);

    const events = await turn(model, [missing]);

    expect(events.some((event) => event.type === "tool")).toBe(false);
    expect(lastResults(requestAt(model, 1))[0]).toMatchObject({ is_error: true });
  });

  it.each([
    ["invalid input", "lookup", { q: 5 }, "invalid_input"],
    ["an unknown tool", "missing", {}, "unknown_tool"],
  ])("sends %s back to the model as an error", async (_label, name, input, code) => {
    const model = scriptedModel([{ calls: [{ name, input }] }, { text: "Oops" }]);

    await turn(model, [lookup]);

    const [result] = lastResults(requestAt(model, 1));
    expect(result).toMatchObject({ is_error: true });
    expect((result as { content: string }).content).toContain(code);
  });

  it("answers parallel calls in one user message, in call order", async () => {
    const slow = defineReadTool({
      name: "slow",
      description: "Slow",
      input: z.object({}),
      run: async () => {
        await new Promise((resolve) => setTimeout(resolve, 20));
        return { data: "slow", label: "slow" };
      },
    });
    const model = scriptedModel([
      {
        calls: [
          { name: "slow", input: {} },
          { name: "lookup", input: { q: "x" } },
        ],
      },
      { text: "Done" },
    ]);

    const events = await turn(model, [slow, lookup]);

    const results = lastResults(requestAt(model, 1));
    expect(results.map((block) => block.type)).toEqual(["tool_result", "tool_result"]);
    expect(events.filter((event) => event.type === "tool").map((event) => event.name)).toEqual([
      "slow",
      "lookup",
    ]);
  });

  it("stops after maxRounds", async () => {
    const call = { calls: [{ name: "lookup", input: { q: "x" } }] };
    const model = scriptedModel([call, call, call]);

    const events = await turn(model, [lookup], 2);

    expect(events.at(-1)).toMatchObject({ type: "error", reason: "limit_rounds" });
    expect(model.requests).toHaveLength(2);
  });

  it("surfaces a max_tokens stop with the partial reply", async () => {
    const model = scriptedModel([{ text: "No", stopReason: "max_tokens" }]);

    const events = await turn(model, []);

    expect(events.at(-1)).toEqual({
      type: "error",
      reason: "max_tokens",
      history: [{ role: "assistant", content: [{ type: "text", text: "No" }] }],
    });
  });

  it("returns no history after a refusal, even after finished rounds", async () => {
    const model = scriptedModel([
      { calls: [{ name: "lookup", input: { q: "x" } }] },
      { text: "No", stopReason: "refusal" },
    ]);

    const events = await turn(model, [lookup]);

    expect(events.at(-1)).toEqual({ type: "error", reason: "refusal", history: [] });
  });

  it("marks the start of every round after the first", async () => {
    const model = scriptedModel([
      { text: "Looking", calls: [{ name: "missing", input: {} }] },
      { text: "Sorry" },
    ]);

    const events = await turn(model, []);

    expect(events.map((event) => event.type)).toEqual(["text", "round", "text", "done"]);
  });

  it("reports a failed model request", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const model = scriptedModel([{ fail: true }]);

    expect(await turn(model, [])).toEqual([{ type: "error", reason: "api", history: [] }]);
  });

  it("keeps the model's content within a turn and only text and tool blocks across turns", async () => {
    const thinking = { type: "thinking", thinking: "hmm", signature: "sig" } as const;
    const model = scriptedModel([
      { extra: [thinking], calls: [{ name: "lookup", input: { q: "a" } }] },
      { text: "ok" },
    ]);

    const events = await turn(model, [lookup]);

    expect(model.requests[1]?.messages[1]?.content).toContainEqual(thinking);
    const done = events.at(-1);
    expect(done?.type === "done" && JSON.stringify(done.history)).not.toContain("thinking");
  });
});

describe("history on every ending", () => {
  const last = (events: AgentEvent[]) => {
    const event = events.at(-1);
    if (event?.type !== "done" && event?.type !== "error") throw new Error("no ending");
    return event.history;
  };

  it("keeps the text of a reply cut off by max_tokens", async () => {
    const model = scriptedModel([{ text: "Half an ans", stopReason: "max_tokens" }]);

    expect(last(await turn(model, []))).toEqual([
      { role: "assistant", content: [{ type: "text", text: "Half an ans" }] },
    ]);
  });

  it("drops a trailing tool_use that never got its result", async () => {
    const model = scriptedModel([
      { text: "Looking", calls: [{ name: "lookup", input: { q: "x" } }], stopReason: "max_tokens" },
    ]);

    expect(last(await turn(model, [lookup]))).toEqual([
      { role: "assistant", content: [{ type: "text", text: "Looking" }] },
    ]);
  });

  it("drops a trailing assistant message that only held tool_use blocks", async () => {
    const model = scriptedModel([
      { calls: [{ name: "lookup", input: { q: "x" } }], stopReason: "refusal" },
    ]);

    expect(last(await turn(model, [lookup]))).toEqual([]);
  });

  it("returns the finished rounds when the model fails later", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const model = scriptedModel([
      { calls: [{ name: "lookup", input: { q: "x" } }] },
      { fail: true },
    ]);

    const history = last(await turn(model, [lookup]));

    expect(history.map((message) => message.role)).toEqual(["assistant", "user"]);
  });

  it("returns every round after limit_rounds", async () => {
    const call = { calls: [{ name: "lookup", input: { q: "x" } }] };
    const model = scriptedModel([call, call]);

    const history = last(await turn(model, [lookup], 2));

    expect(history.map((message) => message.role)).toEqual([
      "assistant",
      "user",
      "assistant",
      "user",
    ]);
  });
});

describe("tool schemas", () => {
  const run = () => Promise.resolve({ data: {}, label: "t" });

  it("builds a JSON schema without validation keywords the API does not accept", () => {
    const tool = defineReadTool({
      name: "t",
      description: "T",
      input: z.object({ title: z.string().min(1).max(200), page: z.number().int().min(1) }),
      run,
    });

    expect(tool.schema).toMatchObject({
      type: "object",
      additionalProperties: false,
      required: ["title", "page"],
    });
    expect(JSON.stringify(tool.schema)).not.toMatch(/minLength|maxLength|minimum/);
  });

  it("keeps fields named like a validation keyword", () => {
    const tool = defineReadTool({
      name: "t",
      description: "T",
      input: z.object({ format: z.string().min(1), pattern: z.string(), minimum: z.number() }),
      run,
    });

    expect(Object.keys((tool.schema as { properties: object }).properties)).toEqual([
      "format",
      "pattern",
      "minimum",
    ]);
    expect(JSON.stringify(tool.schema)).not.toContain("minLength");
  });
});
