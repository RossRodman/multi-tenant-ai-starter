import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  usePathname: () => "/o/acme/assistant",
  useRouter: () => ({ refresh: vi.fn() }),
}));
vi.mock("../../src/app/o/[slug]/assistant/actions", () => ({ deleteConversation: vi.fn() }));

const { AssistantShell } = await import("../../src/app/o/[slug]/assistant/shell");

type ShellProps = Parameters<typeof AssistantShell>[0];

describe("AssistantShell", () => {
  it("heads the page with the organization and a button to hide the chat list", () => {
    const props: ShellProps = {
      slug: "acme",
      organizationName: "Acme",
      conversations: [],
      children: createElement("p", null, "chat"),
    };

    const html = renderToStaticMarkup(createElement(AssistantShell, props));

    expect(html).toContain("Ask questions and take actions in Acme.");
    expect(html).not.toContain("Sees only");
    expect(html).toMatch(/<button[^>]*aria-label="Hide chats"/);
    expect(html).toContain("<p>chat</p>");
  });
});
