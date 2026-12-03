import type { ProposedAction } from "./loop";
import { localHref } from "./proposal-state";
import { ToolError } from "./tool";
import type { Proposal, Tool } from "./tool";

export type ConfirmError = "invalid" | "not_found" | "not_permitted" | "failed";

export type ConfirmResult =
  { ok: true; summary: string; href: string | null } | { ok: false; error: ConfirmError };

export interface IssuedProposal extends Proposal {
  id: string;
}

export interface ClaimedProposal {
  tool: string;
  input: unknown;
}

export interface ProposalStore {
  save(proposed: ProposedAction): Promise<string>;
  claim(id: string): Promise<ClaimedProposal | null>;
  finish(id: string, outcome: { succeeded: boolean; href: string | null }): Promise<void>;
  cancel(id: string): Promise<boolean>;
}

const failure = (error: ConfirmError) => ({ ok: false, error }) as const;

const fromToolError = ({ code }: ToolError): ConfirmError =>
  code === "not_found" || code === "not_permitted" ? code : "failed";

export function createProposals({
  tools,
  store,
}: {
  tools: readonly Tool[];
  store: ProposalStore;
}) {
  async function run(claimed: ClaimedProposal): Promise<ConfirmResult> {
    const tool = tools.find((candidate) => candidate.name === claimed.tool);
    if (tool?.kind !== "write") return failure("invalid");

    const parsed = tool.parse(claimed.input);
    if (!parsed.ok) return failure("invalid");

    try {
      const proposal = await tool.propose(parsed.input);
      if (proposal instanceof ToolError) return failure(fromToolError(proposal));

      const applied = await tool.apply(parsed.input);
      if (applied instanceof ToolError) return failure(fromToolError(applied));
      return { ok: true, summary: proposal.summary, href: localHref(applied.href) };
    } catch (error) {
      console.error("Confirmed action failed", {
        tool: tool.name,
        error: error instanceof Error ? error.message : "unknown",
      });
      return failure("failed");
    }
  }

  return {
    async issue(proposed: ProposedAction): Promise<IssuedProposal> {
      const { toolUseId: _toolUseId, tool: _tool, input: _input, ...card } = proposed;
      return { ...card, id: await store.save(proposed) };
    },

    async confirm(id: string): Promise<ConfirmResult> {
      const claimed = await store.claim(id);
      if (!claimed) return failure("invalid");

      const result = await run(claimed);
      try {
        await store.finish(id, {
          succeeded: result.ok,
          href: result.ok ? result.href : null,
        });
      } catch (error) {
        console.error("Could not save the outcome of a proposal", {
          error: error instanceof Error ? error.message : "unknown",
        });
      }
      return result;
    },

    cancel: (id: string) => store.cancel(id),
  };
}
