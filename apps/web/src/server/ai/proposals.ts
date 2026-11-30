import "server-only";

import { createProposals } from "@repo/ai";
import type { ProposalStore, Tool } from "@repo/ai";
import type { Client, Json } from "@repo/db";

const json = (value: unknown) => value as NonNullable<Json>;

const queryFailed = (what: string, error: unknown): never => {
  throw new Error(`Could not ${what}`, { cause: error });
};

function proposalStore(
  client: Client,
  organizationId: string,
  conversationId?: string,
): ProposalStore {
  return {
    async save({ toolUseId, tool, input, summary, fields, confirmLabel }) {
      if (!conversationId) throw new Error("A proposal needs a conversation");
      const { data, error } = await client
        .from("assistant_proposals")
        .insert({
          conversation_id: conversationId,
          tool_use_id: toolUseId,
          tool,
          input: json(input),
          summary,
          fields: json(fields),
          confirm_label: confirmLabel,
        })
        .select("id")
        .single();
      if (error) return queryFailed("save the proposal", error);
      return data.id;
    },

    async claim(id) {
      const { data, error } = await client.rpc("claim_proposal", {
        proposal_id: id,
        organization_id: organizationId,
      });
      if (error) return queryFailed("claim the proposal", error);
      return data[0] ?? null;
    },

    async finish(id, { succeeded, href }) {
      const { error } = await client.rpc("finish_proposal", {
        proposal_id: id,
        succeeded,
        href: href ?? undefined,
      });
      if (error) queryFailed("finish the proposal", error);
    },

    async cancel(id) {
      const { data, error } = await client.rpc("cancel_proposal", { proposal_id: id });
      if (error) return queryFailed("cancel the proposal", error);
      return data;
    },
  };
}

export const proposalsFor = (
  tools: readonly Tool[],
  client: Client,
  organizationId: string,
  conversationId?: string,
) => createProposals({ tools, store: proposalStore(client, organizationId, conversationId) });
