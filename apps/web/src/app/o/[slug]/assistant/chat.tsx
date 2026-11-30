"use client";

import { useEffect, useLayoutEffect, useRef } from "react";
import type { KeyboardEvent, ReactNode, SyntheticEvent } from "react";

import { LOW_MESSAGES_NOTICE, MAX_MESSAGE_CHARS } from "@/lib/assistant";
import type { AssistantCopy } from "@/lib/assistant";
import { decodeEvents, readRefusal } from "@/lib/assistant-protocol";
import type { ChatRequest } from "@/lib/assistant-protocol";
import { confirmErrorText } from "@/lib/assistant-transcript";
import type { TranscriptItem } from "@/lib/assistant-transcript";

import { cancelProposal, confirmProposal } from "./actions";
import { useChat } from "./chat-state";
import { AssistantAvatar, Transcript } from "./transcript";

export function Chat({
  slug,
  left: pageLeft,
  notice,
  copy,
  conversationId,
  initialItems,
}: {
  slug: string;
  left: number;
  notice: ReactNode;
  copy: AssistantCopy;
  conversationId: string | null;
  initialItems: TranscriptItem[];
}) {
  const { state, dispatch, confirming, focus } = useChat({ conversationId, items: initialItems });
  const scroller = useRef<HTMLDivElement>(null);
  const composer = useRef<HTMLTextAreaElement>(null);
  const follow = useRef(true);
  const locked = notice !== null;
  const { items, busy, draft, epoch } = state;
  const left = state.left ?? pageLeft;

  useLayoutEffect(() => {
    const element = composer.current;
    if (element && focus.take()) {
      element.focus();
      element.setSelectionRange(element.value.length, element.value.length);
    }
    return () => {
      focus.remember(document.activeElement === element);
    };
  }, [focus]);

  useEffect(() => {
    const element = scroller.current;
    if (element && follow.current) element.scrollTop = element.scrollHeight;
  }, [items]);

  async function send(message: string) {
    const request: ChatRequest = {
      message,
      ...(state.conversationId === null ? {} : { conversationId: state.conversationId }),
    };
    follow.current = true;
    dispatch({ type: "asked", epoch, message });
    try {
      const response = await fetch(`/o/${slug}/assistant/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(request),
      });
      if (!response.ok || !response.body) {
        dispatch({ type: "refused", epoch, refusal: await readRefusal(response) });
        return;
      }
      const header = response.headers.get("X-AI-Messages-Left");
      dispatch({ type: "accepted", epoch, left: header === null ? null : Number(header) });
      for await (const event of decodeEvents(response.body)) {
        dispatch({ type: "event", epoch, event });
      }
    } catch {
      dispatch({ type: "failed", epoch });
    } finally {
      dispatch({ type: "settled", epoch });
    }
  }

  function submit(event?: SyntheticEvent) {
    event?.preventDefault();
    const message = draft.trim();
    if (!message || busy || locked) return;
    dispatch({ type: "typed", text: "" });
    void send(message);
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      submit();
    }
  }

  async function confirm(index: number) {
    const item = items[index];
    if (item?.kind !== "proposal" || item.status !== "pending" || confirming.current.has(item.id)) {
      return;
    }
    confirming.current.add(item.id);
    dispatch({ type: "confirming", epoch, index });
    try {
      const result = await confirmProposal(slug, item.id);
      dispatch(
        result.ok
          ? { type: "confirmed", epoch, index, href: result.href }
          : { type: "rejected", epoch, index, message: confirmErrorText(result.error, copy) },
      );
    } catch {
      dispatch({ type: "unfinished", epoch, index });
    } finally {
      confirming.current.delete(item.id);
    }
  }

  async function cancel(index: number) {
    const item = items[index];
    if (item?.kind !== "proposal" || item.status !== "pending") return;
    dispatch({ type: "confirming", epoch, index });
    try {
      const cancelled = await cancelProposal(slug, item.id);
      dispatch(
        cancelled
          ? { type: "cancelled", epoch, index }
          : { type: "rejected", epoch, index, message: confirmErrorText("invalid", copy) },
      );
    } catch {
      dispatch({ type: "rejected", epoch, index, message: confirmErrorText("failed", copy) });
    }
  }

  return (
    <div className="flex h-full flex-col">
      <section className="flex min-h-0 flex-1 flex-col gap-4 rounded-[14px] border border-input bg-background p-5 md:p-7">
        <div
          ref={scroller}
          onScroll={(event) => {
            const element = event.currentTarget;
            follow.current = element.scrollHeight - element.scrollTop - element.clientHeight < 48;
          }}
          className="min-h-0 flex-1 overflow-y-auto"
        >
          {items.length === 0 ? (
            <div className="flex items-center gap-2.5">
              <AssistantAvatar />
              <p className="text-muted-foreground">{copy.emptyState}</p>
            </div>
          ) : (
            <Transcript
              items={items}
              linkLabel={copy.linkLabel}
              onConfirm={(index) => void confirm(index)}
              onCancel={(index) => void cancel(index)}
            />
          )}
        </div>

        <div className="flex flex-col gap-3 border-t border-input pt-4">
          {copy.starters.length > 0 ? (
            <div className="flex flex-wrap gap-2">
              {copy.starters.map((starter) => (
                <button
                  key={starter}
                  type="button"
                  disabled={busy || locked}
                  onClick={() => void send(starter)}
                  className="rounded-full border border-input bg-background px-3.5 py-1.5 text-sm hover:bg-foreground/5 disabled:opacity-60"
                >
                  {starter}
                </button>
              ))}
            </div>
          ) : null}

          <div className="flex flex-col gap-2">
            {notice}
            <form onSubmit={submit} className="flex flex-col gap-1.5">
              <div className="flex items-center gap-3">
                <textarea
                  ref={composer}
                  value={draft}
                  onChange={(event) => {
                    dispatch({ type: "typed", text: event.target.value });
                  }}
                  onKeyDown={onKeyDown}
                  maxLength={MAX_MESSAGE_CHARS}
                  rows={1}
                  disabled={locked}
                  aria-label="Message"
                  placeholder={copy.placeholder}
                  className="field-sizing-content max-h-40 min-h-11 flex-1 resize-none rounded-[10px] border border-input bg-background px-3.5 py-2.5 text-base outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
                />
                <button
                  type="submit"
                  aria-label="Send"
                  disabled={busy || locked || draft.trim() === ""}
                  className="flex size-11 shrink-0 items-center justify-center rounded-[10px] bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-60"
                >
                  <svg
                    viewBox="0 0 20 20"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.6"
                    aria-hidden
                    className="size-[18px]"
                  >
                    <path
                      d="M17 3L9 11M17 3l-5 14-3-6-6-3 14-5z"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </button>
              </div>
              <div className="flex items-center justify-between gap-3 text-[13px] text-muted-foreground">
                <span>
                  The assistant can make mistakes. Actions that change data always ask you to
                  confirm.
                </span>
                {!locked && left <= LOW_MESSAGES_NOTICE ? (
                  <span className="shrink-0">
                    {String(left)} AI {left === 1 ? "message" : "messages"} left this month
                  </span>
                ) : null}
              </div>
            </form>
          </div>
        </div>
      </section>
    </div>
  );
}
