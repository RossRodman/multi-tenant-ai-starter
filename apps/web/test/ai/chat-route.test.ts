import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type * as EnvModule from "../../src/server/env";

import { orgFixtures } from "../fixtures";
import type { User } from "../fixtures";

const { newUser, newOrg } = orgFixtures();

interface State {
  user: { id: string } | null;
  client: unknown;
  configured: boolean;
  start: ReturnType<typeof vi.fn>;
}

const state = vi.hoisted((): State => ({
  user: null,
  client: null,
  configured: true,
  start: vi.fn(),
}));

vi.mock("@/server/session", () => ({ currentUser: () => Promise.resolve(state.user) }));
vi.mock("@/server/supabase/client", () => ({ getSupabase: () => Promise.resolve(state.client) }));
vi.mock("@/server/env", async (importOriginal) => ({
  ...(await importOriginal<typeof EnvModule>()),
  getServerEnv: () => (state.configured ? { anthropicApiKey: "key" } : {}),
}));
vi.mock("@/server/ai/turn", () => ({ startTurn: state.start }));

const { POST } = await import("../../src/app/o/[slug]/assistant/chat/route");

let alice: User;
let outsider: User;
let slug: string;
let foreignSlug: string;

const post = (target: string, body: string = JSON.stringify({ message: "Hi" })) =>
  POST(new Request(`http://localhost/o/${target}/assistant/chat`, { method: "POST", body }), {
    params: Promise.resolve({ slug: target }),
  });

async function* events() {
  await Promise.resolve();
  yield { type: "text" as const, delta: "Hello" };
  yield { type: "done" as const };
}

beforeAll(async () => {
  [alice, outsider] = await Promise.all([newUser("rt-alice"), newUser("rt-outsider")]);
  ({ slug } = await newOrg(alice));
  ({ slug: foreignSlug } = await newOrg(outsider));
});

beforeEach(() => {
  state.user = alice;
  state.client = alice.client;
  state.configured = true;
  state.start.mockReset();
});

describe("POST /o/[slug]/assistant/chat", () => {
  it("answers signed-out requests with 401", async () => {
    state.user = null;

    expect((await post(slug)).status).toBe(401);
    expect(state.start).not.toHaveBeenCalled();
  });

  it("answers a foreign slug and a missing slug identically", async () => {
    const foreign = await post(foreignSlug);
    const missing = await post("no-such-org");

    expect(foreign.status).toBe(404);
    expect(missing.status).toBe(404);
    expect(await foreign.text()).toBe(await missing.text());
    expect(state.start).not.toHaveBeenCalled();
  });

  it("answers 503 without starting a turn when the assistant is not configured", async () => {
    state.configured = false;

    const response = await post(slug);

    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ error: "not_configured" });
    expect(state.start).not.toHaveBeenCalled();
  });

  it("checks access before configuration: a foreign slug is 404 even when not configured", async () => {
    state.configured = false;

    expect((await post(foreignSlug)).status).toBe(404);
  });

  it.each([
    ["invalid", 400],
    ["rate_limited", 429],
    ["limit", 402],
    ["unknown", 500],
  ])("maps the refusal %s to %i", async (refusal, status) => {
    state.start.mockResolvedValue({ ok: false, refusal });

    const response = await post(slug);

    expect(response.status).toBe(status);
    expect(await response.json()).toEqual({ error: refusal });
  });

  it("answers a conversation that is not visible exactly like a missing organization", async () => {
    state.start.mockResolvedValue({ ok: false, refusal: "not_found" });

    const hidden = await post(
      slug,
      JSON.stringify({ conversationId: crypto.randomUUID(), message: "Hi" }),
    );
    const missing = await post("no-such-org");

    expect(hidden.status).toBe(404);
    expect(await hidden.text()).toBe(await missing.text());
    expect(hidden.headers.get("Content-Type")).toBe(missing.headers.get("Content-Type"));
  });

  it("hands the turn the user, the organization and the parsed body", async () => {
    state.start.mockResolvedValue({ ok: false, refusal: "invalid" });

    await post(slug, JSON.stringify({ message: "Hi" }));
    await post(slug, "not json");

    const inputs = state.start.mock.calls.map(([, input]) => input as Record<string, unknown>);
    expect(inputs[0]).toMatchObject({ user: { id: alice.id }, organization: { slug } });
    expect(state.start.mock.calls[0]?.[0]).toMatchObject({ config: { apiKey: "key" } });
    expect(inputs[0]?.body).toEqual({ message: "Hi" });
    expect(inputs[1]?.body).toBeNull();
  });

  it("streams the turn's events as NDJSON with the messages left", async () => {
    state.start.mockResolvedValue({ ok: true, left: 49, events: events() });

    const response = await post(slug);

    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toContain("application/x-ndjson");
    expect(response.headers.get("X-AI-Messages-Left")).toBe("49");
    expect(await response.text()).toBe('{"type":"text","delta":"Hello"}\n{"type":"done"}\n');
  });
});
