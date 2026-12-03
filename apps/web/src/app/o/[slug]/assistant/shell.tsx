"use client";

import { useState } from "react";
import type { ReactNode } from "react";

import type { ConversationSummary } from "@/lib/assistant-conversations";

import { ChatProvider, useNewChat } from "./chat-state";
import { ConversationNav } from "./conversation-list";

export function AssistantShell(props: ShellProps) {
  return (
    <ChatProvider slug={props.slug}>
      <ShellBody {...props} />
    </ChatProvider>
  );
}

interface ShellProps {
  slug: string;
  organizationName: string;
  conversations: ConversationSummary[];
  children: ReactNode;
}

function ShellBody({ slug, organizationName, conversations, children }: ShellProps) {
  const newChat = useNewChat();
  const [listOpen, setListOpen] = useState(true);

  return (
    <div className="flex h-[calc(100dvh-7rem)] flex-col gap-4 md:h-[calc(100dvh-4rem)]">
      <header className="flex flex-col gap-1.5">
        <h1 className="text-[1.625rem] leading-tight font-bold tracking-tight">Assistant</h1>
        <p className="text-muted-foreground">
          Ask questions and take actions in {organizationName}.
        </p>
      </header>
      <div className="flex min-h-0 flex-1 flex-col gap-3 md:flex-row md:gap-5">
        <ConversationNav
          slug={slug}
          conversations={conversations}
          open={listOpen}
          onOpenChange={setListOpen}
          onNewChat={newChat}
        />
        <div className="min-h-0 min-w-0 flex-1">{children}</div>
      </div>
    </div>
  );
}
