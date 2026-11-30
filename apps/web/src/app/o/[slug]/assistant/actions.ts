"use server";

import type { ConfirmResult } from "@repo/ai";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { assistantContext } from "@/server/ai/context";
import type { AssistantContext } from "@/server/ai/context";
import { conversationsIn } from "@/server/ai/conversations";
import { agentScope } from "@/server/ai/domain";
import { proposalsFor } from "@/server/ai/proposals";
import { agentDomain } from "@/server/ai/tools";

const proposalsIn = ({ client, user, organization }: Extract<AssistantContext, { ok: true }>) =>
  proposalsFor(
    agentDomain.tools(agentScope(client, user.id, organization)),
    client,
    organization.id,
  );

export async function confirmProposal(slug: string, id: string): Promise<ConfirmResult> {
  const context = await assistantContext(slug);
  if (!context.ok) return { ok: false, error: "invalid" };

  const result = await proposalsIn(context).confirm(id);
  if (result.ok) revalidatePath(`/o/${context.organization.slug}`, "layout");
  return result;
}

export async function cancelProposal(slug: string, id: string): Promise<boolean> {
  const context = await assistantContext(slug);
  return context.ok ? proposalsIn(context).cancel(id) : false;
}

export async function deleteConversation(slug: string, id: string, open: boolean): Promise<void> {
  const context = await assistantContext(slug);
  if (!context.ok && context.refusal !== "not_configured") return;
  await conversationsIn(context.client, context.organization.id).remove(id);
  revalidatePath(`/o/${context.organization.slug}/assistant`, "layout");
  if (open) redirect(`/o/${context.organization.slug}/assistant`);
}
