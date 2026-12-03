import { createElement } from "react";
import type { ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import type { AssistantCopy } from "../../src/lib/assistant";
import type { TranscriptItem } from "../../src/lib/assistant-transcript";
import { assistantCopy } from "../../src/server/ai/domain";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

const { Chat } = await import("../../src/app/o/[slug]/assistant/chat");
const { ChatProvider } = await import("../../src/app/o/[slug]/assistant/chat-state");

const copy: AssistantCopy = {
  ...assistantCopy({ tools: () => [], prompt: "", copy: {} }),
  starters: ["What is open?"],
  placeholder: "Ask about things",
};

const render = (
  notice: unknown,
  left = 20,
  withCopy = copy,
  stored: { id: string | null; items: TranscriptItem[] } = { id: null, items: [] },
) =>
  renderToStaticMarkup(
    createElement(
      ChatProvider,
      { slug: "acme" } as ComponentProps<typeof ChatProvider>,
      createElement(Chat, {
        slug: "acme",
        left,
        notice: notice as never,
        copy: withCopy,
        conversationId: stored.id,
        initialItems: stored.items,
      }),
    ),
  );

describe("Chat", () => {
  it("shows the starters and keeps the composer usable", () => {
    const html = render(null);

    expect(html).toContain("What is open?");
    expect(html).toContain('placeholder="Ask about things"');
    expect(html).toContain("Actions that change data always ask you to confirm.");
    expect(html).not.toMatch(/<textarea[^>]*disabled=""/);
    expect(html).not.toMatch(/<button[^>]*disabled=""[^>]*>What is open\?/);
  });

  it("shows the notice bar and disables the composer and the starters at the limit", () => {
    const html = render(createElement("p", null, "Limit bar"), 0);

    expect(html).toContain("Limit bar");
    expect(html).toMatch(/<textarea[^>]*disabled=""/);
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>What is open\?/);
    expect(html).toMatch(/aria-label="Send" disabled=""/);
    expect(html).not.toContain("left this month");
  });

  it("shows no starters row without starters, and no domain wording without a domain", () => {
    const html = render(null, 20, assistantCopy({ tools: () => [], prompt: "", copy: {} }));

    expect(html).not.toContain("rounded-full");
    expect(html).not.toMatch(/ticket/i);
  });

  it("renders a stored conversation with its card and no empty-state line", () => {
    const html = render(null, 20, copy, {
      id: "c1",
      items: [
        { kind: "user", text: "Close it" },
        { kind: "activity", label: "Searched tickets" },
        { kind: "assistant", text: "I proposed it." },
        {
          kind: "proposal",
          id: "p1",
          summary: "Close ticket “A”",
          fields: [],
          confirmLabel: "Close ticket",
          status: "pending",
        },
      ],
    });

    expect(html).toContain("Close it");
    expect(html).toContain("Searched tickets");
    expect(html).toMatch(/<button[^>]*>Close ticket<\/button>/);
    expect(html).not.toContain(copy.emptyState);
  });

  it("has no New conversation button: a new chat is a link in the list", () => {
    expect(render(null)).not.toContain("New conversation");
  });
});
