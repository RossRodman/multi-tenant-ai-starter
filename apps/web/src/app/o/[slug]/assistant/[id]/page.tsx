import { notFound } from "next/navigation";

import { assistantPageContext } from "@/server/ai/context";
import { conversationsIn } from "@/server/ai/conversations";
import { transcriptFrom } from "@/server/ai/transcript";

import { AssistantView } from "../view";

export default async function StoredAssistantChat({
  params,
}: {
  params: Promise<{ slug: string; id: string }>;
}) {
  const { slug, id } = await params;
  const context = await assistantPageContext(slug);
  if (!context.ok) return <AssistantView slug={slug} />;

  const conversation = await conversationsIn(context.client, context.organization.id).find(id);
  if (!conversation) notFound();
  const { messages, proposals } = await conversation.load();

  return (
    <AssistantView
      slug={slug}
      conversation={{ id: conversation.id, items: transcriptFrom(messages, proposals, new Date()) }}
    />
  );
}
