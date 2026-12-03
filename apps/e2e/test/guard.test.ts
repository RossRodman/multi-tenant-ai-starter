import { describe, expect, it } from "vitest";

import { assertLoopback } from "../src/guard";

describe("assertLoopback", () => {
  it.each(["http://127.0.0.1:54321", "http://localhost:54321", "http://[::1]:54321"])(
    "accepts %s",
    (url) => {
      expect(() => {
        assertLoopback(url);
      }).not.toThrow();
    },
  );

  it.each(["https://abcd.supabase.co", "http://192.168.1.10:54321", "http://127.0.0.1.evil.test"])(
    "refuses %s",
    (url) => {
      expect(() => {
        assertLoopback(url);
      }).toThrow(/not a local address/);
    },
  );
});
