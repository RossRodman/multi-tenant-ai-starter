"use client";

import { useRouter } from "next/navigation";
import { createContext, useContext, useEffect, useMemo, useReducer, useRef } from "react";
import type { Dispatch, RefObject, ReactNode } from "react";

import { chatReducer, initialChat } from "@/lib/assistant-transcript";
import type { ChatAction, ChatState, TranscriptItem } from "@/lib/assistant-transcript";

interface ChatStore {
  state: ChatState;
  dispatch: Dispatch<ChatAction>;
  confirming: RefObject<Set<string>>;
  focus: { remember: (focused: boolean) => void; take: () => boolean };
}

const Store = createContext<ChatStore | null>(null);

const useStore = () => {
  const store = useContext(Store);
  if (!store) throw new Error("The chat needs its provider");
  return store;
};

export function ChatProvider({ slug, children }: { slug: string; children: ReactNode }) {
  const router = useRouter();
  const [state, dispatch] = useReducer(chatReducer, { base: `/o/${slug}/assistant` }, initialChat);
  const confirming = useRef(new Set<string>());
  const wanted = useRef(false);
  const focus = useMemo(
    () => ({
      remember: (focused: boolean) => {
        wanted.current = focused;
      },
      take: () => {
        const focused = wanted.current;
        wanted.current = false;
        return focused;
      },
    }),
    [],
  );
  const { url, refresh } = state;

  useEffect(() => {
    if (url !== null) window.history.replaceState(null, "", url);
  }, [url]);

  useEffect(() => {
    if (refresh) router.refresh();
  }, [refresh, router]);

  const store = useMemo(() => ({ state, dispatch, confirming, focus }), [state, focus]);
  return <Store.Provider value={store}>{children}</Store.Provider>;
}

export function useNewChat() {
  const { dispatch } = useStore();
  return () => {
    dispatch({ type: "reset" });
  };
}

export function useChat(page: { conversationId: string | null; items: TranscriptItem[] }) {
  const { state, dispatch, confirming, focus } = useStore();
  const changed = page.conversationId !== state.shown;
  const shown: ChatAction = { type: "shown", ...page };

  useEffect(() => {
    if (changed)
      dispatch({ type: "shown", conversationId: page.conversationId, items: page.items });
  }, [changed, dispatch, page.conversationId, page.items]);

  return { state: changed ? chatReducer(state, shown) : state, dispatch, confirming, focus };
}
