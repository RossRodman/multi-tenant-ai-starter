import type { ReactNode } from "react";

import { assistantPageContext } from "@/server/ai/context";
import { conversationsIn } from "@/server/ai/conversations";

import { AssistantShell } from "./shell";

export default async function AssistantLayout({
  children,
  params,
}: Readonly<{ children: ReactNode; params: Promise<{ slug: string }> }>) {
  const context = await assistantPageContext((await params).slug);
  if (!context.ok) return children;

  const { client, organization } = context;
  const conversations = await conversationsIn(client, organization.id).list();

  return (
    <AssistantShell
      slug={organization.slug}
      organizationName={organization.name}
      conversations={conversations}
    >
      {children}
    </AssistantShell>
  );
}
