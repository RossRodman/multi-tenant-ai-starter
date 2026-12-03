import "server-only";

import Anthropic from "@anthropic-ai/sdk";
import { anthropicModel } from "@repo/ai";
import type { ModelClient } from "@repo/ai";

import type { AiConfig } from "../env";

export const getModel = ({ apiKey, model }: AiConfig): ModelClient =>
  anthropicModel(new Anthropic({ apiKey }), { model, effort: "low" });
