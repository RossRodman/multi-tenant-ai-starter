import { describe, expect, it } from "vitest";

import { extractLink } from "../src/links";

describe("extractLink", () => {
  it("returns the path and query of the first matching link", () => {
    const text =
      "Open http://localhost:3000/auth/confirm?token_hash=abc&type=signup&email=a@b.co now";
    expect(extractLink(text, "/auth/confirm")).toBe(
      "/auth/confirm?token_hash=abc&type=signup&email=a@b.co",
    );
  });

  it("decodes HTML entities in href attributes", () => {
    const html =
      '<a href="http://localhost:3000/auth/confirm?token_hash=abc&amp;type=signup">Go</a>';
    expect(extractLink(html, "/auth/confirm")).toBe("/auth/confirm?token_hash=abc&type=signup");
  });

  it("ignores links to other paths", () => {
    expect(extractLink("http://localhost:3000/sign-in", "/auth/confirm")).toBeNull();
  });
});
