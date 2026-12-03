import type {
  AssistantBlock,
  ChatMessage,
  HistoryBlock,
  HistoryMessage,
  ToolResultBlock,
  ToolUseBlock,
} from "./messages";
import type { ModelClient, ModelResponse } from "./model";
import { ToolError } from "./tool";
import type { Proposal, Tool, ToolRow } from "./tool";
import { wrapUntrusted } from "./untrusted";

export interface ProposedAction extends Proposal {
  toolUseId: string;
  tool: string;
  input: unknown;
}

export type ErrorReason = "limit_rounds" | "refusal" | "max_tokens" | "api";

export type AgentEvent =
  | { type: "round" }
  | { type: "text"; delta: string }
  | { type: "tool"; id: string; name: string; label: string; rows?: ToolRow[] }
  | { type: "proposal"; proposal: ProposedAction }
  | { type: "done"; history: HistoryMessage[] }
  | { type: "error"; reason: ErrorReason; history: HistoryMessage[] };

interface TurnOptions {
  system: string;
  history: readonly HistoryMessage[];
  tools: readonly Tool[];
  maxRounds: number;
  signal?: AbortSignal;
}

const AWAITING_CONFIRMATION =
  "The change has not been made. It is shown to the user as a proposal that they can confirm or cancel. Do not repeat it; tell the user briefly what you proposed.";

interface Outcome {
  result: ToolResultBlock;
  event?: AgentEvent;
}

const errorResult = (id: string, code: string, message?: string): ToolResultBlock => ({
  type: "tool_result",
  tool_use_id: id,
  content: JSON.stringify({ error: code, ...(message ? { message } : {}) }),
  is_error: true,
});

async function execute(tools: readonly Tool[], call: ToolUseBlock): Promise<Outcome> {
  const tool = tools.find((candidate) => candidate.name === call.name);
  if (!tool) return { result: errorResult(call.id, "unknown_tool") };

  const parsed = tool.parse(call.input);
  if (!parsed.ok) return { result: errorResult(call.id, "invalid_input", parsed.message) };

  try {
    if (tool.kind === "write") {
      const proposal = await tool.propose(parsed.input);
      if (proposal instanceof ToolError) {
        return { result: errorResult(call.id, proposal.code, proposal.message) };
      }
      return {
        result: { type: "tool_result", tool_use_id: call.id, content: AWAITING_CONFIRMATION },
        event: {
          type: "proposal",
          proposal: { toolUseId: call.id, tool: tool.name, input: parsed.input, ...proposal },
        },
      };
    }

    const read = await tool.run(parsed.input);
    if (read instanceof ToolError) {
      return { result: errorResult(call.id, read.code, read.message) };
    }
    const { data, label, rows = [] } = read;
    return {
      result: { type: "tool_result", tool_use_id: call.id, content: wrapUntrusted(data) },
      event: {
        type: "tool",
        id: call.id,
        name: tool.name,
        label,
        ...(rows.length > 0 ? { rows } : {}),
      },
    };
  } catch (error) {
    console.error("Agent tool failed", {
      tool: tool.name,
      error: error instanceof Error ? error.message : "unknown",
    });
    return { result: errorResult(call.id, "tool_failed") };
  }
}

const isToolUse = (block: AssistantBlock): block is ToolUseBlock => block.type === "tool_use";

function forHistory(message: ChatMessage, open: boolean): HistoryMessage | null {
  if (typeof message.content === "string") return message as HistoryMessage;
  const content = message.content.filter(
    (block): block is HistoryBlock =>
      block.type !== "thinking" &&
      block.type !== "redacted_thinking" &&
      !(open && block.type === "tool_use"),
  );
  return content.length > 0 ? { role: message.role, content } : null;
}

function settle(produced: readonly ChatMessage[]): HistoryMessage[] {
  const last = produced.at(-1);
  const open = last?.role === "assistant";
  return produced
    .map((message, index) => forHistory(message, open && index === produced.length - 1))
    .filter((message) => message !== null);
}

export async function* runTurn(
  model: ModelClient,
  { system, history, tools, maxRounds, signal }: TurnOptions,
): AsyncGenerator<AgentEvent> {
  const messages: ChatMessage[] = [...history];
  const produced: ChatMessage[] = [];
  const definitions = tools.map(({ name, description, schema }) => ({ name, description, schema }));

  for (let round = 0; round < maxRounds; round++) {
    if (round > 0) yield { type: "round" };
    let response: ModelResponse;
    try {
      const stream = model.stream({ system, messages, tools: definitions, signal });
      for await (const delta of stream.text) yield { type: "text", delta };
      response = await stream.final;
    } catch (error) {
      console.error("Model request failed", {
        error: error instanceof Error ? error.message : "unknown",
      });
      yield { type: "error", reason: "api", history: settle(produced) };
      return;
    }

    const assistant: ChatMessage = { role: "assistant", content: response.content };
    messages.push(assistant);
    produced.push(assistant);

    if (response.stopReason === "refusal") {
      yield { type: "error", reason: "refusal", history: [] };
      return;
    }

    if (response.stopReason === "max_tokens") {
      yield { type: "error", reason: "max_tokens", history: settle(produced) };
      return;
    }

    const calls = response.content.filter(isToolUse);
    if (response.stopReason !== "tool_use" || calls.length === 0) {
      yield { type: "done", history: settle(produced) };
      return;
    }

    const outcomes = await Promise.all(calls.map((call) => execute(tools, call)));
    for (const { event } of outcomes) if (event) yield event;

    const results: ChatMessage = { role: "user", content: outcomes.map(({ result }) => result) };
    messages.push(results);
    produced.push(results);
  }

  yield { type: "error", reason: "limit_rounds", history: settle(produced) };
}
