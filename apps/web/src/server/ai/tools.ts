import "server-only";

import type { AgentDomain } from "./domain";

// eslint-disable-next-line no-restricted-imports -- the one place the core registers the demo module's contribution
import { demoAgent } from "@/demo/agent";

export const agentDomain: AgentDomain = demoAgent;
