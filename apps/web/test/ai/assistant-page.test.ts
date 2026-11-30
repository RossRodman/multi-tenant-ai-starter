import { Fragment, createElement } from "react";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const pageContext = vi.fn();
const getAiUsage = vi.fn();
const getBilling = vi.fn();
const find = vi.fn();

vi.mock("@/server/ai/context", () => ({ assistantPageContext: pageContext }));
vi.mock("@/server/ai/usage", () => ({ getAiUsage }));
vi.mock("@/server/billing", () => ({ getBilling }));
vi.mock("@/server/ai/conversations", () => ({ conversationsIn: () => ({ find }) }));
vi.mock("../../src/app/o/[slug]/assistant/chat", () => ({
  Chat: ({
    left,
    notice,
    conversationId,
    initialItems,
  }: {
    left: number;
    notice: unknown;
    conversationId: string | null;
    initialItems: unknown[];
  }) =>
    createElement(
      Fragment,
      null,
      `chat:${String(left)}`,
      conversationId === null
        ? ""
        : `:conversation:${conversationId}:${String(initialItems.length)}`,
      notice === null ? "" : "bar:",
      notice as ReactNode,
    ),
}));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("not-found");
  },
}));

const { AssistantView } = await import("../../src/app/o/[slug]/assistant/view");

const resetsOn = new Date("2026-12-01T00:00:00Z");

const access = (role: string) => ({
  user: { id: "user-1" },
  organization: { id: "org-1", name: "Acme", slug: "acme", role },
  client: {},
});

const asRole = (role: string) => {
  pageContext.mockResolvedValue({
    ok: true,
    config: { apiKey: "key", model: "m" },
    ...access(role),
  });
};

const render = async (role: string) => {
  asRole(role);
  return renderToStaticMarkup(await AssistantView({ slug: "acme" }));
};

beforeEach(() => {
  vi.resetAllMocks();
  getAiUsage.mockResolvedValue({ used: 3, limit: 50, resetsOn });
  getBilling.mockResolvedValue({ plan: "free" });
});

describe("assistant page", () => {
  it("shows the chat with the messages left and no bar", async () => {
    expect(await render("member")).toBe("chat:47");
    expect(getBilling).not.toHaveBeenCalled();
  });

  it("answers a failed usage lookup with 404", async () => {
    getAiUsage.mockResolvedValue(null);
    asRole("member");

    await expect(AssistantView({ slug: "acme" })).rejects.toThrow("not-found");
  });

  it("names the env variable to owners and admins when it is not configured", async () => {
    for (const role of ["owner", "admin", "member"]) {
      pageContext.mockResolvedValue({ ok: false, refusal: "not_configured", ...access(role) });
      const html = renderToStaticMarkup(await AssistantView({ slug: "acme" }));

      expect(html).toContain("isn&#x27;t configured");
      expect(html.includes("ANTHROPIC_API_KEY")).toBe(role !== "member");
    }
    expect(getAiUsage).not.toHaveBeenCalled();
  });

  it("renders the notice for an owner at the limit with the upgrade links and the reset date", async () => {
    getAiUsage.mockResolvedValue({ used: 50, limit: 50, resetsOn });

    const html = await render("owner");

    expect(html).toContain("chat:0bar:");
    expect(html).toContain("all 50 AI messages this month");
    expect(html).toContain("Upgrade to Pro");
    expect(html).toContain("Compare plans");
    expect(html).toContain("resets Dec 1, 2026");
  });

  it("asks admins and members at the limit to ask an owner", async () => {
    getAiUsage.mockResolvedValue({ used: 50, limit: 50, resetsOn });

    const html = await render("admin");

    expect(html).toContain("Ask an owner to upgrade the plan.");
    expect(html).not.toContain("Upgrade to");
  });

  it("hands a stored conversation to the chat", async () => {
    asRole("member");
    const items = [{ kind: "user", text: "Hi" }];

    const html = renderToStaticMarkup(
      await AssistantView({ slug: "acme", conversation: { id: "c1", items: items as never } }),
    );

    expect(html).toContain("chat:47:conversation:c1:1");
  });
});

describe("stored conversation page", () => {
  const load = vi.fn();

  const open = async (id: string) => {
    const { default: Page } = await import("../../src/app/o/[slug]/assistant/[id]/page");
    return Page({ params: Promise.resolve({ slug: "acme", id }) });
  };

  beforeEach(() => {
    load.mockResolvedValue({ messages: [], proposals: [] });
    asRole("member");
  });

  it("answers an id that is not visible with 404", async () => {
    find.mockResolvedValue(null);

    await expect(open("c-foreign")).rejects.toThrow("not-found");
    expect(load).not.toHaveBeenCalled();
  });

  it("renders a visible conversation with its stored items", async () => {
    find.mockResolvedValue({ id: "c1", title: "Hi", load });
    load.mockResolvedValue({
      messages: [{ message: { role: "user", content: "Hi" }, activity: null }],
      proposals: [],
    });

    const element = await open("c1");

    expect(element.props).toMatchObject({
      slug: "acme",
      conversation: { id: "c1", items: [{ kind: "user", text: "Hi" }] },
    });
  });

  it("falls back to the view, which explains it, when the assistant is not configured", async () => {
    pageContext.mockResolvedValue({ ok: false, refusal: "not_configured", ...access("member") });

    const element = await open("c1");

    expect(find).not.toHaveBeenCalled();
    expect(element.props).toEqual({ slug: "acme" });
  });
});
