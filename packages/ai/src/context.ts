import { historySize } from "./messages";
import type { HistoryMessage } from "./messages";

interface WindowOptions {
  maxChars: number;
  outcomeOf: (toolUseId: string) => string | undefined;
}

function withOutcomes(
  message: HistoryMessage,
  outcomeOf: WindowOptions["outcomeOf"],
): HistoryMessage {
  if (typeof message.content === "string") return message;
  return {
    ...message,
    content: message.content.map((block) => {
      if (block.type !== "tool_result") return block;
      const content = outcomeOf(block.tool_use_id);
      return content === undefined
        ? block
        : { type: "tool_result", tool_use_id: block.tool_use_id, content };
    }),
  };
}

const startsTurn = ({ role, content }: HistoryMessage) =>
  role === "user" && typeof content === "string";

export function contextWindow(
  stored: readonly HistoryMessage[],
  { maxChars, outcomeOf }: WindowOptions,
): HistoryMessage[] {
  const turns: HistoryMessage[][] = [];
  for (const message of stored) {
    if (startsTurn(message)) turns.push([withOutcomes(message, outcomeOf)]);
    else turns.at(-1)?.push(withOutcomes(message, outcomeOf));
  }

  const kept: HistoryMessage[][] = [];
  let size = 0;
  for (const turn of turns.toReversed()) {
    size += historySize(turn);
    if (size > maxChars) break;
    kept.unshift(turn);
  }
  return kept.flat();
}
