import type { ErrorReason, ProposalField, ToolRow } from "@repo/ai";

export type { ErrorReason, ProposalField, ToolRow };

export interface ChatRequest {
  conversationId?: string;
  message: string;
}

const REFUSALS = [
  "not_configured",
  "invalid",
  "not_found",
  "rate_limited",
  "limit",
  "unknown",
] as const;

export type Refusal = (typeof REFUSALS)[number];

export type WireEvent =
  | { type: "conversation"; id: string }
  | { type: "round" }
  | { type: "text"; delta: string }
  | { type: "tool"; name: string; label: string; rows?: ToolRow[] }
  | {
      type: "proposal";
      id: string;
      summary: string;
      fields: ProposalField[];
      confirmLabel: string;
    }
  | { type: "done" }
  | { type: "error"; reason: ErrorReason };

export const encodeEvent = (event: WireEvent) => `${JSON.stringify(event)}\n`;

export async function* decodeEvents(body: ReadableStream<Uint8Array>): AsyncGenerator<WireEvent> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  for (;;) {
    const { done, value } = await reader.read();
    buffer += decoder.decode(value, { stream: !done });
    const lines = buffer.split("\n");
    buffer = done ? "" : (lines.pop() ?? "");
    for (const line of lines) if (line !== "") yield JSON.parse(line) as WireEvent;
    if (done) return;
  }
}

export async function readRefusal(response: Response): Promise<Refusal> {
  if (response.status === 404) return "not_found";
  const payload = (await response.json().catch(() => null)) as { error?: unknown } | null;
  return REFUSALS.find((refusal) => refusal === payload?.error) ?? "unknown";
}
