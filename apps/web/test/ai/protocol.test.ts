import { describe, expect, it } from "vitest";

import { decodeEvents, encodeEvent, readRefusal } from "../../src/lib/assistant-protocol";
import type { WireEvent } from "../../src/lib/assistant-protocol";

const events: WireEvent[] = [
  { type: "conversation", id: "c1" },
  { type: "text", delta: "Hello\nthere" },
  { type: "round" },
  { type: "done" },
];

function streamOf(chunks: Uint8Array[]) {
  return new ReadableStream<Uint8Array>({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(chunk);
      controller.close();
    },
  });
}

async function decode(stream: ReadableStream<Uint8Array>) {
  const decoded: WireEvent[] = [];
  for await (const event of decodeEvents(stream)) decoded.push(event);
  return decoded;
}

describe("assistant protocol", () => {
  it("encodes one event per line, escaping newlines inside text", () => {
    const encoded = events.map(encodeEvent).join("");

    expect(encoded.split("\n")).toHaveLength(events.length + 1);
    expect(encoded).toContain('{"type":"text","delta":"Hello\\nthere"}\n');
  });

  it("decodes what was encoded", async () => {
    const bytes = new TextEncoder().encode(events.map(encodeEvent).join(""));

    expect(await decode(streamOf([bytes]))).toEqual(events);
  });

  it("decodes events split across chunks, including inside a multi-byte character", async () => {
    const event: WireEvent = { type: "text", delta: "naïve “quotes” 🙂" };
    const bytes = new TextEncoder().encode(encodeEvent(event) + encodeEvent({ type: "round" }));
    const chunks = Array.from(bytes, (byte) => Uint8Array.of(byte));

    expect(await decode(streamOf(chunks))).toEqual([event, { type: "round" }]);
  });

  it("decodes a last line that has no trailing newline", async () => {
    const bytes = new TextEncoder().encode(JSON.stringify({ type: "round" }));

    expect(await decode(streamOf([bytes]))).toEqual([{ type: "round" }]);
  });

  it("yields what arrived before a stream that ends without done", async () => {
    const [first] = events;
    if (!first) throw new Error("no event");
    const bytes = new TextEncoder().encode(encodeEvent(first));

    expect(await decode(streamOf([bytes]))).toEqual([first]);
  });

  it("carries the conversation id first and no history or token anywhere", () => {
    const encoded = events.map(encodeEvent).join("");

    expect(encoded.startsWith('{"type":"conversation"')).toBe(true);
    expect(encoded).not.toMatch(/history|token/);
  });
});

describe("readRefusal", () => {
  it("reads the refusal from the response body", async () => {
    const response = Response.json({ error: "limit" }, { status: 402 });

    expect(await readRefusal(response)).toBe("limit");
  });

  it("reads an empty 404 as a missing conversation", async () => {
    expect(await readRefusal(new Response(null, { status: 404 }))).toBe("not_found");
  });

  it.each([
    ["an unknown code", () => Response.json({ error: "teapot" })],
    ["an empty body", () => new Response(null, { status: 401 })],
    ["a body that is not JSON", () => new Response("<html>", { status: 502 })],
  ])("falls back to unknown for %s", async (_label, make) => {
    expect(await readRefusal(make())).toBe("unknown");
  });
});
