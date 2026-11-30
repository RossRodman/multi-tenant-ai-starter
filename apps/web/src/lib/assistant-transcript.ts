import type { CardState, ConfirmError } from "@repo/ai";

import type { AssistantCopy } from "./assistant";
import type { ErrorReason, ProposalField, Refusal, ToolRow, WireEvent } from "./assistant-protocol";

export type TranscriptItem =
  | { kind: "user"; text: string }
  | { kind: "assistant"; text: string }
  | { kind: "activity"; label: string }
  | { kind: "results"; rows: ToolRow[] }
  | { kind: "notice"; text: string }
  | {
      kind: "proposal";
      id: string;
      summary: string;
      fields: ProposalField[];
      confirmLabel: string;
      status: CardState;
      message?: string;
      href?: string | null;
    };

export interface ChatState {
  items: TranscriptItem[];
  conversationId: string | null;
  base: string;
  left: number | null;
  epoch: number;
  shown: string | null;
  busy: boolean;
  draft: string;
  freshBubble: boolean;
  asking: { message: string; isNew: boolean } | null;
  refreshWanted: boolean;
  url: string | null;
  refresh: boolean;
}

type Scoped<Action> = Action & { epoch: number };

export type ChatAction =
  | { type: "typed"; text: string }
  | { type: "shown"; conversationId: string | null; items: TranscriptItem[] }
  | { type: "reset" }
  | Scoped<{ type: "asked"; message: string }>
  | Scoped<{ type: "accepted"; left: number | null }>
  | Scoped<{ type: "event"; event: WireEvent }>
  | Scoped<{ type: "refused"; refusal: Refusal }>
  | Scoped<{ type: "failed" }>
  | Scoped<{ type: "settled" }>
  | Scoped<{ type: "confirming"; index: number }>
  | Scoped<{ type: "confirmed"; index: number; href: string | null }>
  | Scoped<{ type: "rejected"; index: number; message: string }>
  | Scoped<{ type: "unfinished"; index: number }>
  | Scoped<{ type: "cancelled"; index: number }>;

export const initialChat = ({
  base,
  left = null,
  items = [],
  conversationId = null,
}: {
  base: string;
  left?: number | null;
  items?: TranscriptItem[];
  conversationId?: string | null;
}): ChatState => ({
  items,
  conversationId,
  base,
  left,
  epoch: 0,
  shown: conversationId,
  busy: false,
  draft: "",
  freshBubble: false,
  asking: null,
  refreshWanted: false,
  url: null,
  refresh: false,
});

const ERROR_TEXT: Record<ErrorReason, string> = {
  limit_rounds: "The assistant took too many steps. Try a narrower question.",
  refusal: "The assistant declined to answer that.",
  max_tokens: "The reply was cut off. Try a narrower question.",
  api: "The assistant could not answer. Try again.",
};

const REFUSAL_TEXT: Record<Refusal, string> = {
  not_configured: ERROR_TEXT.api,
  invalid: ERROR_TEXT.api,
  not_found: "This conversation no longer exists.",
  rate_limited: "You are sending messages too fast. Wait a moment.",
  limit: ERROR_TEXT.api,
  unknown: ERROR_TEXT.api,
};

export function confirmErrorText(error: ConfirmError, { confirmErrors }: AssistantCopy) {
  switch (error) {
    case "not_found":
    case "not_permitted":
      return confirmErrors[error];
    case "invalid":
      return "This proposal has expired or was already used.";
    case "failed":
      return "This change could not be made.";
  }
}

const notice = (text: string): TranscriptItem => ({ kind: "notice", text });

function patchProposal(
  state: ChatState,
  index: number,
  change: Partial<Extract<TranscriptItem, { kind: "proposal" }>>,
): ChatState {
  return {
    ...state,
    items: state.items.map((item, at) =>
      at === index && item.kind === "proposal" ? { ...item, ...change } : item,
    ),
  };
}

function receive(state: ChatState, event: WireEvent): ChatState {
  switch (event.type) {
    case "conversation":
      return {
        ...state,
        conversationId: event.id,
        refreshWanted: true,
        url: state.asking?.isNew ? `${state.base}/${event.id}` : state.url,
      };
    case "round":
      return { ...state, freshBubble: true };
    case "text": {
      const last = state.items.at(-1);
      const items =
        last?.kind === "assistant" && !state.freshBubble
          ? [...state.items.slice(0, -1), { ...last, text: last.text + event.delta }]
          : [...state.items, { kind: "assistant" as const, text: event.delta }];
      return { ...state, items, freshBubble: false };
    }
    case "tool": {
      const results: TranscriptItem[] = event.rows?.length
        ? [{ kind: "results", rows: event.rows }]
        : [];
      return {
        ...state,
        items: [...state.items, { kind: "activity", label: event.label }, ...results],
      };
    }
    case "proposal":
      return {
        ...state,
        items: [
          ...state.items,
          {
            kind: "proposal",
            id: event.id,
            summary: event.summary,
            fields: event.fields,
            confirmLabel: event.confirmLabel,
            status: "pending",
          },
        ],
      };
    case "done":
      return state;
    case "error": {
      const items = [...state.items, notice(ERROR_TEXT[event.reason])];
      return event.reason === "refusal" && state.asking?.isNew
        ? { ...state, items, conversationId: null, refreshWanted: false, url: state.base }
        : { ...state, items };
    }
  }
}

export function chatReducer(state: ChatState, action: ChatAction): ChatState {
  if ("epoch" in action && action.epoch !== state.epoch) {
    return action.type === "settled" ? { ...state, refresh: true } : state;
  }

  switch (action.type) {
    case "shown":
      if (action.conversationId === null && state.conversationId !== null) {
        return state.conversationId === state.shown
          ? { ...initialChat({ base: state.base }), epoch: state.epoch + 1 }
          : state;
      }
      return action.conversationId === state.conversationId
        ? { ...state, shown: action.conversationId }
        : {
            ...initialChat({
              base: state.base,
              left: state.left,
              items: action.items,
              conversationId: action.conversationId,
            }),
            epoch: state.epoch + 1,
          };
    case "reset":
      return {
        ...initialChat({ base: state.base }),
        epoch: state.epoch + 1,
        shown: state.shown,
      };
    case "typed":
      return { ...state, draft: action.text };
    case "asked":
      return {
        ...state,
        items: [...state.items, { kind: "user", text: action.message }],
        freshBubble: true,
        busy: true,
        asking: { message: action.message, isNew: state.conversationId === null },
        refreshWanted: false,
        refresh: false,
      };
    case "accepted":
      return { ...state, left: action.left ?? state.left };
    case "event":
      return receive(state, action.event);
    case "refused":
      return action.refusal === "limit"
        ? {
            ...state,
            items: state.items.slice(0, -1),
            left: 0,
            draft: state.asking?.message ?? state.draft,
            refreshWanted: true,
          }
        : { ...state, items: [...state.items, notice(REFUSAL_TEXT[action.refusal])] };
    case "failed":
      return { ...state, items: [...state.items, notice(ERROR_TEXT.api)] };
    case "settled":
      return { ...state, busy: false, asking: null, refresh: state.refreshWanted };
    case "confirming":
      return patchProposal(state, action.index, { status: "confirming" });
    case "confirmed":
      return patchProposal(state, action.index, { status: "done", href: action.href });
    case "rejected":
      return patchProposal(state, action.index, { status: "failed", message: action.message });
    case "unfinished":
      return patchProposal(state, action.index, { status: "unfinished" });
    case "cancelled": {
      const item = state.items[action.index];
      return item?.kind === "proposal" &&
        (item.status === "pending" || item.status === "confirming")
        ? patchProposal(state, action.index, { status: "cancelled" })
        : state;
    }
  }
}
