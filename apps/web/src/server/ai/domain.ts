import "server-only";

import type { Tool } from "@repo/ai";
import type { Client, MembershipRole } from "@repo/db";

import type { AssistantCopy } from "@/lib/assistant";

export interface AgentScope {
  client: Client;
  organizationId: string;
  userId: string;
  role: MembershipRole;
  slug: string;
  organizationName: string;
}

export interface AgentDomain {
  tools: (scope: AgentScope) => Tool[];
  prompt: string;
  copy: Partial<AssistantCopy>;
}

const NEUTRAL_COPY: AssistantCopy = {
  starters: [],
  placeholder: "Ask a question",
  emptyState: "How can I help?",
  linkLabel: "View",
  confirmErrors: {
    not_found: "That item no longer exists.",
    not_permitted: "You can no longer change that item.",
  },
};

export const assistantCopy = ({ copy }: AgentDomain): AssistantCopy => ({
  ...NEUTRAL_COPY,
  ...copy,
});

export function agentScope(
  client: Client,
  userId: string,
  organization: { id: string; slug: string; name: string; role: MembershipRole },
): AgentScope {
  return {
    client,
    organizationId: organization.id,
    userId,
    role: organization.role,
    slug: organization.slug,
    organizationName: organization.name,
  };
}
