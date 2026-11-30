import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ usePathname: () => "/o/acme/assistant" }));
vi.mock("../../src/app/o/[slug]/assistant/actions", () => ({ deleteConversation: vi.fn() }));

const { ConversationNav } = await import("../../src/app/o/[slug]/assistant/conversation-list");

const render = () =>
  renderToStaticMarkup(
    createElement(ConversationNav, {
      slug: "acme",
      conversations: [{ id: "c1", title: "Open tickets", updatedAt: "2026-11-30T10:24:00Z" }],
    }),
  );

describe("ConversationNav", () => {
  it("offers a new chat, says who sees the chats and opens the list from a Chats button on mobile", () => {
    const html = render();

    expect(html).toContain('href="/o/acme/assistant"');
    expect(html).toContain("New chat");
    expect(html).toContain("Only you can see your chats.");
    expect(html).toMatch(/<button[^>]*>Chats<\/button>/);
  });

  it("leaves the grouped rows to the browser, which knows the time zone", () => {
    const html = render();

    expect(html).not.toContain("Open tickets");
    expect(html).not.toContain("Today");
  });
});
