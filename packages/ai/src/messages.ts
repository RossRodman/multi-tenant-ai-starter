import { z } from "zod";

export interface TextBlock {
  type: "text";
  text: string;
}

export interface ToolUseBlock {
  type: "tool_use";
  id: string;
  name: string;
  input: unknown;
}

export interface ToolResultBlock {
  type: "tool_result";
  tool_use_id: string;
  content: string;
  is_error?: boolean;
}

export interface ThinkingBlock {
  type: "thinking" | "redacted_thinking";
  [key: string]: unknown;
}

export type AssistantBlock = TextBlock | ToolUseBlock | ThinkingBlock;
export type HistoryBlock = TextBlock | ToolUseBlock | ToolResultBlock;

export interface ChatMessage {
  role: "user" | "assistant";
  content: string | (AssistantBlock | ToolResultBlock)[];
}

export interface HistoryMessage {
  role: "user" | "assistant";
  content: string | HistoryBlock[];
}

export const historyMessageSchema: z.ZodType<HistoryMessage> = z.object({
  role: z.enum(["user", "assistant"]),
  content: z.union([
    z.string(),
    z.array(
      z.discriminatedUnion("type", [
        z.object({ type: z.literal("text"), text: z.string() }),
        z.object({
          type: z.literal("tool_use"),
          id: z.string(),
          name: z.string(),
          input: z.record(z.string(), z.unknown()),
        }),
        z.object({
          type: z.literal("tool_result"),
          tool_use_id: z.string(),
          content: z.string(),
          is_error: z.boolean().optional(),
        }),
      ]),
    ),
  ]),
});

export function historySize(history: readonly HistoryMessage[]) {
  let size = 0;
  for (const { content } of history) {
    if (typeof content === "string") {
      size += content.length;
      continue;
    }
    for (const block of content) {
      if (block.type === "text") size += block.text.length;
      else if (block.type === "tool_result") size += block.content.length;
      else size += JSON.stringify(block.input).length;
    }
  }
  return size;
}
