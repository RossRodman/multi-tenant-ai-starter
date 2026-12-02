import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = join(import.meta.dirname, "../src/app/o");

describe("organization not-found pages", () => {
  it("renders the organization card without reading the requested slug", () => {
    const source = readFileSync(join(root, "not-found.tsx"), "utf8");
    expect(source).not.toMatch(/params|usePathname|headers\(\)/);
    expect(source).toMatch(/export default async function \w+\(\)/);
  });
});
