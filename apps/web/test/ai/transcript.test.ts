import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { Transcript } from "../../src/app/o/[slug]/assistant/transcript";

describe("Transcript", () => {
  it("renders model text escaped, without anchors or elements from it", () => {
    const hostile = [
      "<script>alert(1)</script>",
      '<img src=x onerror="alert(2)">',
      "[click me](javascript:alert(3))",
      "https://evil.example/phish",
    ].join("\n");

    const html = renderToStaticMarkup(
      Transcript({ items: [{ kind: "assistant", text: hostile }], linkLabel: "View" }),
    );

    expect(html).not.toContain("<script");
    expect(html).not.toContain("<img");
    expect(html).not.toContain("<a ");
    expect(html).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");
    expect(html).toContain("javascript:alert(3)");
    expect(html).toContain("whitespace-pre-wrap");
  });

  it("renders a proposal summary as text and links only the server-provided href", () => {
    const html = renderToStaticMarkup(
      Transcript({
        linkLabel: "View",
        items: [
          {
            kind: "proposal",
            summary: "Close <b>it</b>",
            fields: [],
            confirmLabel: "Close ticket",
            id: "t",
            status: "done",
            href: "/o/acme/tickets/1",
          },
          { kind: "assistant", text: "[x](https://evil.example)" },
        ],
      }),
    );

    expect(html).toContain("Close &lt;b&gt;it&lt;/b&gt;");
    expect(html.match(/<a /g)).toHaveLength(1);
    expect(html).toContain('href="/o/acme/tickets/1"');
    expect(html).toContain(">View</a>");
  });

  it("shows what a proposal will write, as text", () => {
    const html = renderToStaticMarkup(
      Transcript({
        linkLabel: "View",
        items: [
          {
            kind: "proposal",
            summary: "Edit ticket “A”",
            confirmLabel: "Save changes",
            fields: [{ label: "Body", value: '<a href="https://evil.example">pay now</a>' }],
            id: "t",
            status: "pending",
          },
        ],
      }),
    );

    expect(html).toContain("Body");
    expect(html).toContain("&lt;a href=");
    expect(html).not.toContain("<a ");
  });

  it("disables Confirm while a proposal is pending and offers neither once it is used", () => {
    const confirming = renderToStaticMarkup(
      Transcript({
        linkLabel: "View",
        items: [
          {
            kind: "proposal",
            summary: "S",
            fields: [],
            confirmLabel: "Close ticket",
            id: "t",
            status: "confirming",
          },
        ],
      }),
    );
    const used = renderToStaticMarkup(
      Transcript({
        linkLabel: "View",
        items: [
          {
            kind: "proposal",
            summary: "S",
            fields: [],
            confirmLabel: "Close ticket",
            id: "t",
            status: "done",
          },
        ],
      }),
    );

    expect(confirming).toMatch(/<button[^>]*disabled[^>]*>Close ticket/);
    expect(used).not.toContain("Close ticket");
  });

  it("names the button after the action and shows a status change from its old value", () => {
    const html = renderToStaticMarkup(
      Transcript({
        linkLabel: "View",
        items: [
          {
            kind: "proposal",
            summary: "Close ticket “A”",
            fields: [{ label: "Status", value: "Closed", from: "Open" }],
            confirmLabel: "Close ticket",
            id: "t",
            status: "pending",
          },
        ],
      }),
    );

    expect(html).toContain("Open → Closed");
    expect(html).toMatch(/<button[^>]*>Close ticket<\/button>/);
    expect(html).toContain(">Cancel<");
  });

  it("lists search results as links to the server-built hrefs and keeps model text unlinked", () => {
    const html = renderToStaticMarkup(
      Transcript({
        linkLabel: "View",
        items: [
          { kind: "activity", label: "search_tickets · Acme" },
          { kind: "assistant", text: "[Printer](https://evil.example)" },
          {
            kind: "results",
            rows: [
              {
                title: "Printer <b>is</b> down",
                detail: "Open · Alice",
                href: "/o/acme/tickets/1",
              },
              { title: "Scanner", detail: "Closed · Bob", href: "/o/acme/tickets/2" },
            ],
          },
        ],
      }),
    );

    expect(html).toContain("search_tickets · Acme");
    expect(html.match(/<a /g)).toHaveLength(2);
    expect(html).toContain('href="/o/acme/tickets/1"');
    expect(html).toContain("Printer &lt;b&gt;is&lt;/b&gt; down");
    expect(html).toContain("Closed · Bob");
    expect(html).not.toContain('evil.example"');
  });

  it.each([
    ["expired", "Expired"],
    ["unfinished", "Not completed"],
    ["cancelled", "Cancelled"],
  ] as const)("shows a %s proposal as %s without buttons", (status, text) => {
    const html = renderToStaticMarkup(
      Transcript({
        linkLabel: "View",
        items: [
          {
            kind: "proposal",
            id: "t",
            summary: "S",
            fields: [],
            confirmLabel: "Close ticket",
            status,
          },
        ],
      }),
    );

    expect(html).toContain(text);
    expect(html).not.toContain("<button");
  });
});
