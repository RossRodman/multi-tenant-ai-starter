import "server-only";

import { contextWindow, proposalState, runTurn } from "@repo/ai";
import type { HistoryMessage, ModelClient } from "@repo/ai";
import type { Client, MembershipRole } from "@repo/db";
import { z } from "zod";

import { MAX_HISTORY_CHARS, MAX_MESSAGE_CHARS, conversationTitle } from "@/lib/assistant";
import type { ChatRequest, Refusal, WireEvent } from "@/lib/assistant-protocol";

import type { AiConfig } from "../env";
import { conversationsIn } from "./conversations";
import type { Activity } from "./conversations";
import { agentScope } from "./domain";
import type { AgentDomain } from "./domain";
import { proposalsFor } from "./proposals";
import { systemPrompt } from "./prompt";
import { reserveAiMessage } from "./usage";

const MAX_ROUNDS = 6;

const request = z.object({
  conversationId: z.uuid().optional(),
  message: z.string().trim().min(1).max(MAX_MESSAGE_CHARS),
}) satisfies z.ZodType<ChatRequest>;

export interface TurnDeps {
  config: AiConfig;
  model: (config: AiConfig) => ModelClient;
  limiter: { hit: (key: string) => { ok: boolean } };
  domain: AgentDomain;
}

export interface TurnInput {
  user: { id: string };
  organization: { id: string; slug: string; name: string; role: MembershipRole };
  client: Client;
  body: unknown;
  signal?: AbortSignal;
}

export type TurnStart =
  { ok: true; left: number; events: AsyncGenerator<WireEvent> } | { ok: false; refusal: Refusal };

const refuse = (refusal: Refusal) => ({ ok: false, refusal }) as const;

function channel<T>() {
  const queue: T[] = [];
  let closed = false;
  let wake: (() => void) | undefined;
  const notify = () => {
    wake?.();
    wake = undefined;
  };
  return {
    push(item: T) {
      queue.push(item);
      notify();
    },
    close() {
      closed = true;
      notify();
    },
    async *drain() {
      for (;;) {
        const item = queue.shift();
        if (item !== undefined) yield item;
        else if (closed) return;
        else
          await new Promise<void>((resolve) => {
            wake = resolve;
          });
      }
    },
  };
}

export async function startTurn(
  { config, model, limiter, domain }: TurnDeps,
  { user, organization, client, body, signal }: TurnInput,
): Promise<TurnStart> {
  const parsed = request.safeParse(body);
  if (!parsed.success) return refuse("invalid");
  const { conversationId: requested, message } = parsed.data;

  if (!limiter.hit(user.id).ok) return refuse("rate_limited");

  try {
    const conversations = conversationsIn(client, organization.id);
    const existing = requested === undefined ? null : await conversations.find(requested);
    if (requested !== undefined && !existing) return refuse("not_found");

    const reservation = await reserveAiMessage(client, organization.id);
    if (!reservation.ok) return refuse(reservation.error);

    const conversation = existing ?? (await conversations.create(conversationTitle(message)));
    const stored = await conversation.load();

    const now = new Date();
    const outcomes = new Map(
      stored.proposals.map((proposal) => [
        proposal.toolUseId,
        proposalState(proposal, now).outcome,
      ]),
    );
    const history = contextWindow(
      stored.messages.map(({ message: item }) => item),
      {
        maxChars: MAX_HISTORY_CHARS - message.length,
        outcomeOf: (toolUseId) => outcomes.get(toolUseId),
      },
    );

    const scope = agentScope(client, user.id, organization);
    const tools = domain.tools(scope);
    const proposals = proposalsFor(tools, client, organization.id, conversation.id);
    const userMessage: HistoryMessage = { role: "user", content: message };
    const turn = runTurn(model(config), {
      system: systemPrompt(organization.name, new Date(), domain.prompt),
      history: [...history, userMessage],
      tools,
      maxRounds: MAX_ROUNDS,
      signal,
    });

    const out = channel<WireEvent>();
    const activity: Activity = {};

    async function store(produced: readonly HistoryMessage[] | null) {
      try {
        if (produced === null) await conversation.discard();
        else await conversation.record(userMessage, produced, activity);
      } catch (error) {
        console.error("Could not store the turn", {
          error: error instanceof Error ? error.message : "unknown",
        });
      }
    }

    async function pump() {
      out.push({ type: "conversation", id: conversation.id });
      let ending: WireEvent = { type: "error", reason: "api" };
      let produced: readonly HistoryMessage[] | null = [];
      try {
        for await (const event of turn) {
          switch (event.type) {
            case "tool": {
              const { id, ...wire } = event;
              activity[id] = { label: event.label, ...(event.rows ? { rows: event.rows } : {}) };
              out.push(wire);
              break;
            }
            case "proposal":
              out.push({ type: "proposal", ...(await proposals.issue(event.proposal)) });
              break;
            case "done":
              ending = { type: "done" };
              produced = event.history;
              break;
            case "error":
              ending = { type: "error", reason: event.reason };
              produced = event.reason === "refusal" ? null : event.history;
              break;
            default:
              out.push(event);
          }
        }
      } catch (error) {
        console.error("Assistant turn failed", {
          error: error instanceof Error ? error.message : "unknown",
        });
      }
      await store(produced);
      out.push(ending);
      out.close();
    }

    void pump();
    return { ok: true, left: reservation.left, events: out.drain() };
  } catch (error) {
    console.error("Could not start an assistant turn", {
      error: error instanceof Error ? error.message : "unknown",
    });
    return refuse("unknown");
  }
}
