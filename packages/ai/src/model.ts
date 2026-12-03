import type Anthropic from "@anthropic-ai/sdk";

import type { AssistantBlock, ChatMessage } from "./messages";

export type StopReason = "end_turn" | "tool_use" | "max_tokens" | "refusal" | "other";

export interface ToolDefinition {
  name: string;
  description: string;
  schema: Record<string, unknown>;
}

export interface ModelRequest {
  system: string;
  messages: ChatMessage[];
  tools: ToolDefinition[];
  signal?: AbortSignal;
}

export interface ModelResponse {
  content: AssistantBlock[];
  stopReason: StopReason;
}

export interface ModelClient {
  stream(request: ModelRequest): { text: AsyncIterable<string>; final: Promise<ModelResponse> };
}

export interface AnthropicModelOptions {
  model: string;
  effort: "low" | "medium" | "high";
  maxTokens?: number;
}

const DEFAULT_MAX_TOKENS = 16_000;
const STOP_REASONS: Record<string, StopReason> = {
  end_turn: "end_turn",
  tool_use: "tool_use",
  max_tokens: "max_tokens",
  refusal: "refusal",
};

export function anthropicModel(
  client: Anthropic,
  { model, effort, maxTokens = DEFAULT_MAX_TOKENS }: AnthropicModelOptions,
): ModelClient {
  return {
    stream({ system, messages, tools, signal }) {
      const stream = client.messages.stream(
        {
          model,
          max_tokens: maxTokens,
          output_config: { effort },
          system,
          messages: messages as Anthropic.MessageParam[],
          ...(tools.length > 0 && {
            tools: tools.map((tool) => ({
              name: tool.name,
              description: tool.description,
              input_schema: tool.schema as Anthropic.Tool.InputSchema,
              strict: true,
            })),
          }),
        },
        { signal },
      );

      async function* text() {
        for await (const event of stream) {
          if (event.type === "content_block_delta" && event.delta.type === "text_delta") {
            yield event.delta.text;
          }
        }
      }

      const final = (async () => {
        const message = await stream.finalMessage();
        return {
          content: message.content as AssistantBlock[],
          stopReason: STOP_REASONS[message.stop_reason ?? ""] ?? "other",
        };
      })();
      final.catch(() => undefined);

      return { text: text(), final };
    },
  };
}
