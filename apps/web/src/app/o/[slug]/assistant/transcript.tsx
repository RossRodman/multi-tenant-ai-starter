import type { CardState } from "@repo/ai";
import Link from "next/link";
import type { Route } from "next";

import type { TranscriptItem } from "@/lib/assistant-transcript";
import { cn } from "@/lib/utils";

const fromAssistant = (item: TranscriptItem | undefined) =>
  item !== undefined && item.kind !== "user";

const PROPOSAL_STATUS: Record<Exclude<CardState, "pending" | "confirming" | "failed">, string> = {
  done: "Done",
  cancelled: "Cancelled",
  expired: "Expired",
  unfinished: "Not completed",
};

export function AssistantAvatar() {
  return (
    <span
      aria-hidden
      className="flex size-8 shrink-0 items-center justify-center rounded-[10px] bg-primary text-primary-foreground"
    >
      <svg viewBox="0 0 16 16" fill="currentColor" className="size-4">
        <path d="M8 1.5l1.4 3.9 3.9 1.4-3.9 1.4L8 12.1 6.6 8.2 2.7 6.8l3.9-1.4L8 1.5z" />
        <path d="M12.5 10.5l.6 1.6 1.6.6-1.6.6-.6 1.6-.6-1.6-1.6-.6 1.6-.6.6-1.6z" />
      </svg>
    </span>
  );
}

export function Transcript({
  items,
  linkLabel,
  onConfirm,
  onCancel,
}: {
  items: readonly TranscriptItem[];
  linkLabel: string;
  onConfirm?: (index: number) => void;
  onCancel?: (index: number) => void;
}) {
  return (
    <ol className="flex flex-col gap-3" aria-label="Conversation">
      {items.map((item, index) => (
        <li key={index} className={cn("flex gap-3", item.kind === "user" && "justify-end")}>
          {fromAssistant(item) ? (
            fromAssistant(items[index - 1]) ? (
              <span className="size-8 shrink-0" aria-hidden />
            ) : (
              <AssistantAvatar />
            )
          ) : null}
          {item.kind === "user" ? (
            <p className="max-w-[70%] rounded-[14px] rounded-br-[4px] bg-primary px-4 py-3 whitespace-pre-wrap text-primary-foreground">
              {item.text}
            </p>
          ) : null}
          {item.kind === "assistant" ? (
            <p className="max-w-[85%] leading-relaxed whitespace-pre-wrap">{item.text}</p>
          ) : null}
          {item.kind === "activity" ? (
            <p className="inline-flex items-center gap-1.5 self-start rounded-lg border border-input px-2.5 py-1 text-xs font-medium text-muted-foreground">
              <svg
                viewBox="0 0 16 16"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
                aria-hidden
                className="size-3.5"
              >
                <ellipse cx="8" cy="4" rx="5" ry="2" />
                <path d="M3 4v4c0 1.1 2.2 2 5 2s5-.9 5-2V4M3 8v4c0 1.1 2.2 2 5 2s5-.9 5-2V8" />
              </svg>
              {item.label}
            </p>
          ) : null}
          {item.kind === "results" ? (
            <ul className="flex w-full max-w-[85%] flex-col text-sm">
              {item.rows.map((row, at) => (
                <li key={at} className="border-t border-input first:border-t-0">
                  <Link
                    href={row.href as Route}
                    className="flex flex-wrap items-baseline gap-x-2 py-2 hover:bg-foreground/5"
                  >
                    <span className="font-semibold">{row.title}</span>
                    <span className="text-muted-foreground">{row.detail}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : null}
          {item.kind === "notice" ? (
            <p role="alert" className="px-1 text-[13px] text-destructive-muted-foreground">
              {item.text}
            </p>
          ) : null}
          {item.kind === "proposal" ? (
            <div className="flex w-full max-w-[85%] flex-col gap-3 rounded-[14px] border border-input bg-background p-4">
              <div className="flex flex-col gap-1">
                <span className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                  Proposed change
                </span>
                <p className="font-semibold whitespace-pre-wrap">{item.summary}</p>
              </div>
              {item.fields.length > 0 ? (
                <dl className="flex max-h-64 flex-col gap-2 overflow-auto rounded-lg border border-input px-3 py-2.5 text-sm">
                  {item.fields.map((field) => (
                    <div key={field.label} className="flex flex-col gap-0.5">
                      <dt className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                        {field.label}
                      </dt>
                      <dd className="break-words whitespace-pre-wrap">
                        {field.from === undefined ? field.value : `${field.from} → ${field.value}`}
                      </dd>
                    </div>
                  ))}
                </dl>
              ) : null}
              {item.status === "pending" || item.status === "confirming" ? (
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={item.status === "confirming"}
                    onClick={() => onConfirm?.(index)}
                    className="h-9 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-60"
                  >
                    {item.confirmLabel}
                  </button>
                  <button
                    type="button"
                    disabled={item.status === "confirming"}
                    onClick={() => onCancel?.(index)}
                    className="h-9 rounded-lg border border-input bg-background px-4 text-sm font-medium hover:bg-foreground/5 disabled:opacity-60"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <p className="flex items-center gap-3 text-sm text-muted-foreground">
                  {item.status === "failed"
                    ? (item.message ?? "This change could not be made.")
                    : PROPOSAL_STATUS[item.status]}
                  {item.status === "done" && item.href ? (
                    <Link
                      href={item.href as Route}
                      className="font-semibold text-ring underline-offset-4 hover:underline"
                    >
                      {linkLabel}
                    </Link>
                  ) : null}
                </p>
              )}
            </div>
          ) : null}
        </li>
      ))}
    </ol>
  );
}
