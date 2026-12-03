import type { ProposedAction } from "../src/loop";
import type { AssistantBlock } from "../src/messages";
import type { ModelClient, ModelRequest, ModelResponse, StopReason } from "../src/model";
import type { ProposalStore } from "../src/proposals";

export interface ScriptedStep {
  extra?: AssistantBlock[];
  text?: string;
  calls?: { name: string; input: unknown }[];
  stopReason?: StopReason;
  fail?: boolean;
}

export type ScriptedModel = ModelClient & { requests: ModelRequest[] };

export function scriptedModel(
  steps: (ScriptedStep | ((request: ModelRequest) => ScriptedStep))[],
): ScriptedModel {
  const requests: ModelRequest[] = [];
  let next = 0;

  return {
    requests,
    stream(request) {
      requests.push(structuredClone(request));
      const step = steps[next++];
      if (!step) throw new Error("The scripted model ran out of steps");
      const {
        extra = [],
        text = "",
        calls = [],
        stopReason,
        fail,
      } = typeof step === "function" ? step(request) : step;

      const content: AssistantBlock[] = [...extra];
      if (text) content.push({ type: "text", text });
      calls.forEach((call, index) => {
        content.push({ type: "tool_use", id: `toolu_${String(next)}_${String(index)}`, ...call });
      });
      const response: ModelResponse = {
        content,
        stopReason: stopReason ?? (calls.length > 0 ? "tool_use" : "end_turn"),
      };

      async function* chunks() {
        await Promise.resolve();
        if (fail) throw new Error("scripted failure");
        if (text) yield text;
      }
      const final = fail
        ? Promise.reject(new Error("scripted failure"))
        : Promise.resolve(response);
      final.catch(() => undefined);
      return { text: chunks(), final };
    },
  };
}

export type MemoryProposalStore = ProposalStore & {
  status(id: string): string | undefined;
  expire(id: string): void;
  failFinish(): void;
};

const PROPOSAL_TTL_MS = 15 * 60 * 1000;

export function memoryProposalStore(now: () => Date = () => new Date()): MemoryProposalStore {
  const rows = new Map<string, { tool: string; input: unknown; status: string; expiresAt: Date }>();
  let finishFails = false;

  return {
    save({ tool, input }: ProposedAction) {
      const id = crypto.randomUUID();
      rows.set(id, {
        tool,
        input,
        status: "pending",
        expiresAt: new Date(now().getTime() + PROPOSAL_TTL_MS),
      });
      return Promise.resolve(id);
    },
    claim(id) {
      const row = rows.get(id);
      if (row?.status !== "pending" || row.expiresAt <= now()) return Promise.resolve(null);
      row.status = "confirming";
      return Promise.resolve({ tool: row.tool, input: row.input });
    },
    finish(id, { succeeded }) {
      const row = rows.get(id);
      if (finishFails) return Promise.reject(new Error("store down"));
      if (row?.status === "confirming") row.status = succeeded ? "confirmed" : "failed";
      return Promise.resolve();
    },
    cancel(id) {
      const row = rows.get(id);
      if (row?.status !== "pending") return Promise.resolve(false);
      row.status = "cancelled";
      return Promise.resolve(true);
    },
    status: (id) => rows.get(id)?.status,
    expire(id) {
      const row = rows.get(id);
      if (row) row.expiresAt = new Date(now().getTime() - 1);
    },
    failFinish() {
      finishFails = true;
    },
  };
}
