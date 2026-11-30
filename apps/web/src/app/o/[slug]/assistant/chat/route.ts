import "server-only";

import { encodeEvent } from "@/lib/assistant-protocol";
import type { Refusal } from "@/lib/assistant-protocol";
import { assistantContext } from "@/server/ai/context";
import { getModel } from "@/server/ai/model";
import { agentDomain } from "@/server/ai/tools";
import { startTurn } from "@/server/ai/turn";
import { chatLimiter } from "@/server/rate-limit";

export const runtime = "nodejs";

const REFUSAL_STATUS: Record<Refusal, number> = {
  not_configured: 503,
  invalid: 400,
  not_found: 404,
  rate_limited: 429,
  limit: 402,
  unknown: 500,
};

export async function POST(request: Request, context: { params: Promise<{ slug: string }> }) {
  const assistant = await assistantContext((await context.params).slug);
  if (!assistant.ok) {
    switch (assistant.refusal) {
      case "signed_out":
        return new Response(null, { status: 401 });
      case "not_found":
        return new Response(null, { status: 404 });
      case "not_configured":
        return Response.json(
          { error: "not_configured" },
          { status: REFUSAL_STATUS.not_configured },
        );
    }
  }

  const { config, user, organization, client } = assistant;
  const turn = await startTurn(
    { config, model: getModel, limiter: chatLimiter, domain: agentDomain },
    {
      user,
      organization,
      client,
      body: await request.json().catch(() => null),
      signal: request.signal,
    },
  );
  if (!turn.ok) {
    if (turn.refusal === "not_found") return new Response(null, { status: 404 });
    return Response.json({ error: turn.refusal }, { status: REFUSAL_STATUS[turn.refusal] });
  }

  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async pull(controller) {
      const next = await turn.events.next();
      if (next.done) controller.close();
      else controller.enqueue(encoder.encode(encodeEvent(next.value)));
    },
    async cancel() {
      await turn.events.return(undefined);
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-store",
      "X-AI-Messages-Left": String(turn.left),
    },
  });
}
