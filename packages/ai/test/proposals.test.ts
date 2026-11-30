import { describe, expect, it, vi } from "vitest";
import { z } from "zod";

import { ToolError, createProposals, defineReadTool, defineWriteTool } from "../src";
import type { ProposedAction, Tool } from "../src";
import { memoryProposalStore } from "../src/testing";

function setup(
  overrides: { propose?: () => Promise<unknown>; apply?: () => Promise<unknown> } = {},
) {
  const apply = vi.fn(overrides.apply ?? (() => Promise.resolve({ href: "/o/acme/things/7" })));
  const propose = vi.fn(
    overrides.propose ??
      (() => Promise.resolve({ summary: "Change 7", fields: [], confirmLabel: "Confirm" })),
  );
  const change = defineWriteTool({
    name: "change",
    description: "Change",
    input: z.object({ id: z.string() }),
    propose: propose as never,
    apply: apply as never,
  });
  const read = defineReadTool({
    name: "look",
    description: "Look",
    input: z.object({}),
    run: () => Promise.resolve({ data: {}, label: "look" }),
  });
  const tools: Tool[] = [change, read];
  const store = memoryProposalStore();
  const proposals = createProposals({ tools, store });
  const action: ProposedAction = {
    toolUseId: "toolu_1",
    tool: "change",
    input: { id: "7" },
    summary: "Change 7",
    fields: [{ label: "Id", value: "7" }],
    confirmLabel: "Confirm",
  };
  return { apply, propose, proposals, action, store };
}

describe("createProposals", () => {
  it("issues only what the card shows, plus the id", async () => {
    const { proposals, action } = setup();

    const issued = await proposals.issue(action);

    expect(Object.keys(issued).sort()).toEqual(["confirmLabel", "fields", "id", "summary"]);
  });

  it("saves the proposal through the store as pending", async () => {
    const { proposals, action, store } = setup();

    const { id } = await proposals.issue(action);

    expect(store.status(id)).toBe("pending");
  });

  it("confirms an issued proposal: propose again, apply once, return the link", async () => {
    const { proposals, action, apply, propose, store } = setup();
    const { id } = await proposals.issue(action);

    expect(await proposals.confirm(id)).toEqual({
      ok: true,
      summary: "Change 7",
      href: "/o/acme/things/7",
    });
    expect(propose).toHaveBeenCalledWith({ id: "7" });
    expect(apply).toHaveBeenCalledTimes(1);
    expect(store.status(id)).toBe("confirmed");
  });

  it("claims once: a second and a parallel confirm are invalid and apply nothing more", async () => {
    const { proposals, action, apply } = setup();
    const { id } = await proposals.issue(action);

    const results = await Promise.all([proposals.confirm(id), proposals.confirm(id)]);

    expect(results.filter((result) => result.ok)).toHaveLength(1);
    expect(results).toContainEqual({ ok: false, error: "invalid" });
    expect(await proposals.confirm(id)).toEqual({ ok: false, error: "invalid" });
    expect(apply).toHaveBeenCalledTimes(1);
  });

  it("answers invalid for an id the store does not claim", async () => {
    const { proposals, apply } = setup();

    expect(await proposals.confirm("missing")).toEqual({ ok: false, error: "invalid" });
    expect(apply).not.toHaveBeenCalled();
  });

  it("fails a claimed proposal for a read tool, an unknown tool and input that no longer parses", async () => {
    const { proposals, store } = setup();
    const save = (tool: string, input: unknown) =>
      proposals.issue({ toolUseId: tool, tool, input, summary: "", fields: [], confirmLabel: "" });

    for (const [tool, input] of [
      ["look", {}],
      ["gone", {}],
      ["change", { id: 5 }],
    ] as const) {
      const { id } = await save(tool, input);
      expect(await proposals.confirm(id)).toEqual({ ok: false, error: "invalid" });
      expect(store.status(id)).toBe("failed");
    }
  });

  it.each([
    ["not_found", "not_found"],
    ["not_permitted", "not_permitted"],
    ["other", "failed"],
  ])(
    "maps a %s error from the re-check to %s, does not apply and marks it failed",
    async (code, error) => {
      const { proposals, action, apply, store } = setup({
        propose: () => Promise.resolve(new ToolError(code)),
      });
      const { id } = await proposals.issue(action);

      expect(await proposals.confirm(id)).toEqual({ ok: false, error });
      expect(apply).not.toHaveBeenCalled();
      expect(store.status(id)).toBe("failed");
    },
  );

  it("maps an apply error and a thrown error to failures", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const gone = setup({ apply: () => Promise.resolve(new ToolError("not_found")) });
    const broken = setup({ apply: () => Promise.reject(new Error("db down")) });
    const goneId = (await gone.proposals.issue(gone.action)).id;
    const brokenId = (await broken.proposals.issue(broken.action)).id;

    expect(await gone.proposals.confirm(goneId)).toEqual({ ok: false, error: "not_found" });
    expect(await broken.proposals.confirm(brokenId)).toEqual({ ok: false, error: "failed" });
    expect(gone.store.status(goneId)).toBe("failed");
    expect(broken.store.status(brokenId)).toBe("failed");
  });

  it("keeps a confirmed result when saving the outcome fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const { proposals, action, store } = setup();
    const { id } = await proposals.issue(action);
    store.failFinish();

    expect(await proposals.confirm(id)).toMatchObject({ ok: true });
  });

  it.each([undefined, "https://evil.example/x", "//evil.example", "/\\evil.example"])(
    "returns no link for %s",
    async (href) => {
      const { proposals, action } = setup({ apply: () => Promise.resolve({ href }) });

      const result = await proposals.confirm((await proposals.issue(action)).id);

      expect(result).toMatchObject({ ok: true, href: null });
    },
  );

  it("cancels a pending proposal once; it can no longer be confirmed", async () => {
    const { proposals, action, apply, store } = setup();
    const { id } = await proposals.issue(action);

    expect(await proposals.cancel(id)).toBe(true);
    expect(await proposals.cancel(id)).toBe(false);
    expect(await proposals.confirm(id)).toEqual({ ok: false, error: "invalid" });
    expect(store.status(id)).toBe("cancelled");
    expect(apply).not.toHaveBeenCalled();
  });

  it("does not cancel a confirmed proposal or an unknown id", async () => {
    const { proposals, action } = setup();
    const { id } = await proposals.issue(action);
    await proposals.confirm(id);

    expect(await proposals.cancel(id)).toBe(false);
    expect(await proposals.cancel("missing")).toBe(false);
  });

  it("does not confirm an expired proposal", async () => {
    const { proposals, action, apply, store } = setup();
    const { id } = await proposals.issue(action);
    store.expire(id);

    expect(await proposals.confirm(id)).toEqual({ ok: false, error: "invalid" });
    expect(apply).not.toHaveBeenCalled();
    expect(store.status(id)).toBe("pending");
  });
});
