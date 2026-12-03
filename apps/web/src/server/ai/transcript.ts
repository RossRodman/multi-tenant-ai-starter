import "server-only";

import { localHref, proposalState } from "@repo/ai";

import type { TranscriptItem } from "@/lib/assistant-transcript";

import type { StoredMessage, StoredProposal } from "./conversations";

export function transcriptFrom(
  stored: readonly StoredMessage[],
  proposals: readonly StoredProposal[],
  now: Date,
): TranscriptItem[] {
  const byToolUse = new Map(proposals.map((proposal) => [proposal.toolUseId, proposal]));
  const start = stored.findIndex(
    ({ message }) => message.role === "user" && typeof message.content === "string",
  );
  const items: TranscriptItem[] = [];

  for (const { message, activity } of start === -1 ? [] : stored.slice(start)) {
    if (typeof message.content === "string") {
      if (message.content !== "") {
        items.push({ kind: message.role === "user" ? "user" : "assistant", text: message.content });
      }
      continue;
    }
    if (message.role === "user") continue;

    for (const block of message.content) {
      if (block.type === "text") {
        if (block.text !== "") items.push({ kind: "assistant", text: block.text });
      } else if (block.type === "tool_use") {
        const shown = activity?.[block.id];
        const proposal = byToolUse.get(block.id);
        if (shown) {
          items.push({ kind: "activity", label: shown.label });
          const rows = (shown.rows ?? []).filter((row) => localHref(row.href) !== null);
          if (rows.length > 0) items.push({ kind: "results", rows });
        } else if (proposal) {
          items.push({
            kind: "proposal",
            id: proposal.id,
            summary: proposal.summary,
            fields: proposal.fields,
            confirmLabel: proposal.confirmLabel,
            status: proposalState(proposal, now).card,
            href: localHref(proposal.href),
          });
        }
      }
    }
  }
  return items;
}
