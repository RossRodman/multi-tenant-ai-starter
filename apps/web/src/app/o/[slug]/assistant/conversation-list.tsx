"use client";

import type { Route } from "next";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, useSyncExternalStore, useTransition } from "react";

import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button, buttonVariants } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { groupConversations } from "@/lib/assistant-conversations";
import type { ConversationSummary } from "@/lib/assistant-conversations";
import { cn } from "@/lib/utils";

import { deleteConversation } from "./actions";

const PanelIcon = () => (
  <svg
    viewBox="0 0 16 16"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.5"
    aria-hidden
    className="size-4"
  >
    <rect x="2" y="3" width="12" height="10" rx="2" />
    <path d="M6 3v10" />
  </svg>
);

const PlusIcon = () => (
  <svg
    viewBox="0 0 16 16"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.75"
    aria-hidden
    className="size-4"
  >
    <path d="M8 3v10M3 8h10" strokeLinecap="round" />
  </svg>
);

const subscribe = () => () => undefined;

function List({
  slug,
  conversations,
  onNewChat,
  onCollapse,
  onNavigate,
}: {
  slug: string;
  conversations: ConversationSummary[];
  onNewChat?: () => void;
  onCollapse?: () => void;
  onNavigate?: () => void;
}) {
  const pathname = usePathname();
  const mounted = useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
  const [pending, setPending] = useState<ConversationSummary | null>(null);
  const [deleting, startDelete] = useTransition();
  const base = `/o/${slug}/assistant`;
  const groups = mounted
    ? groupConversations(
        conversations,
        new Date(),
        Intl.DateTimeFormat().resolvedOptions().timeZone,
      )
    : [];

  function remove(conversation: ConversationSummary) {
    startDelete(async () => {
      const open = pathname === `${base}/${conversation.id}`;
      if (open) onNewChat?.();
      await deleteConversation(slug, conversation.id, open);
      setPending(null);
    });
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <div className="flex gap-2">
        <Link
          href={base as Route}
          onClick={() => {
            onNewChat?.();
            onNavigate?.();
          }}
          className={cn(buttonVariants(), "min-w-0 flex-1 gap-2")}
        >
          <PlusIcon />
          New chat
        </Link>
        {onCollapse ? (
          <button
            type="button"
            aria-label="Hide chats"
            onClick={onCollapse}
            className="flex size-11 shrink-0 items-center justify-center rounded-[10px] border border-input hover:bg-foreground/5"
          >
            <PanelIcon />
          </button>
        ) : null}
      </div>

      <nav aria-label="Conversations" className="min-h-0 overflow-y-auto">
        {groups.map((group) => (
          <section key={group.label} className="flex flex-col gap-0.5 pb-3">
            <h2 className="px-2 pb-1 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
              {group.label}
            </h2>
            {group.items.map((item) => {
              const href = `${base}/${item.id}`;
              const conversation = conversations.find(({ id }) => id === item.id);
              return (
                <div key={item.id} className="group relative">
                  <Link
                    href={href as Route}
                    onClick={onNavigate}
                    aria-current={pathname === href ? "page" : undefined}
                    className={cn(
                      "flex flex-col rounded-lg px-2.5 py-1.5 pr-9 hover:bg-foreground/5",
                      pathname === href && "bg-accent text-accent-foreground hover:bg-accent",
                    )}
                  >
                    <span className="truncate text-sm font-medium">{item.title}</span>
                    <span className="text-xs text-muted-foreground">{item.time}</span>
                  </Link>
                  <button
                    type="button"
                    aria-label={`Delete ${item.title}`}
                    onClick={() => {
                      if (conversation) setPending(conversation);
                    }}
                    className="absolute top-1/2 right-1.5 flex size-7 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground opacity-0 group-hover:opacity-100 hover:bg-foreground/10 focus-visible:opacity-100 pointer-coarse:opacity-100"
                  >
                    <svg
                      viewBox="0 0 16 16"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.5"
                      aria-hidden
                      className="size-4"
                    >
                      <path
                        d="M2.5 4.5h11M6 4.5V3h4v1.5M4 4.5l.6 8h6.8l.6-8"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </button>
                </div>
              );
            })}
          </section>
        ))}
      </nav>

      <p className="text-[13px] text-muted-foreground">Only you can see your chats.</p>

      <AlertDialog
        open={pending !== null}
        onOpenChange={(open) => {
          if (!open && !deleting) setPending(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogTitle className="text-lg font-semibold">Delete this chat?</AlertDialogTitle>
          <AlertDialogDescription className="text-muted-foreground">
            “{pending?.title}” and its proposals are deleted for good.
          </AlertDialogDescription>
          <div className="flex justify-end gap-2">
            <AlertDialogCancel asChild>
              <Button type="button" variant="outline" className="w-auto px-4" disabled={deleting}>
                Cancel
              </Button>
            </AlertDialogCancel>
            <Button
              type="button"
              className="w-auto px-4"
              disabled={deleting}
              onClick={() => {
                if (pending) remove(pending);
              }}
            >
              Delete
            </Button>
          </div>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

export function ConversationNav({
  slug,
  conversations,
  open: listOpen = true,
  onOpenChange,
  onNewChat,
}: {
  slug: string;
  conversations: ConversationSummary[];
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  onNewChat?: () => void;
}) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <aside
        id="chat-list"
        className={cn(
          "hidden max-h-full w-64 shrink-0 self-start flex-col overflow-y-auto rounded-[14px] border border-input bg-background p-3",
          listOpen && "md:flex",
        )}
      >
        <List
          slug={slug}
          conversations={conversations}
          onNewChat={onNewChat}
          onCollapse={() => {
            onOpenChange?.(false);
          }}
        />
      </aside>
      {listOpen ? null : (
        <div className="hidden shrink-0 flex-col gap-2 self-start rounded-[14px] border border-input bg-background p-2 md:flex">
          <button
            type="button"
            aria-label="Show chats"
            aria-controls="chat-list"
            aria-expanded={false}
            onClick={() => {
              onOpenChange?.(true);
            }}
            className="flex size-9 items-center justify-center rounded-lg border border-input hover:bg-foreground/5"
          >
            <PanelIcon />
          </button>
          <Link
            href={`/o/${slug}/assistant` as Route}
            aria-label="New chat"
            onClick={onNewChat}
            className="flex size-9 items-center justify-center rounded-lg bg-primary text-primary-foreground hover:bg-primary/90"
          >
            <PlusIcon />
          </Link>
        </div>
      )}
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetTrigger className="h-9 self-start rounded-lg border border-input bg-background px-4 text-sm font-medium hover:bg-foreground/5 md:hidden">
          Chats
        </SheetTrigger>
        <SheetContent className="gap-4 p-4">
          <SheetTitle className="text-lg font-semibold">Chats</SheetTitle>
          <List
            slug={slug}
            conversations={conversations}
            onNewChat={onNewChat}
            onNavigate={() => {
              setOpen(false);
            }}
          />
        </SheetContent>
      </Sheet>
    </>
  );
}
