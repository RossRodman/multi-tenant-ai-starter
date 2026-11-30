import { describe, expect, it } from "vitest";

import type { WireEvent } from "../../src/lib/assistant-protocol";
import { chatReducer, confirmErrorText, initialChat } from "../../src/lib/assistant-transcript";
import type { ChatAction, ChatState, TranscriptItem } from "../../src/lib/assistant-transcript";

const base = "/o/acme/assistant";

const fresh = (options: { items?: TranscriptItem[]; conversationId?: string } = {}) =>
  initialChat({ base, left: 12, ...options });

type Step = ChatAction extends infer Action
  ? Action extends unknown
    ? Omit<Action, "epoch">
    : never
  : never;

const play = (actions: Step[], from: ChatState = fresh()) =>
  actions.reduce(
    (state, action) => chatReducer(state, { epoch: state.epoch, ...action } as ChatAction),
    from,
  );

const event = (wire: WireEvent): Step => ({ type: "event", event: wire });

const proposal: WireEvent = {
  type: "proposal",
  id: "p1",
  summary: "Close it",
  fields: [],
  confirmLabel: "Close",
};

describe("chatReducer", () => {
  it("streams text into one bubble and starts a new one after a round", () => {
    const state = play([
      { type: "asked", message: "Hi" },
      event({ type: "text", delta: "Hel" }),
      event({ type: "text", delta: "lo" }),
      event({ type: "round" }),
      event({ type: "text", delta: "Again" }),
    ]);

    expect(state.items).toEqual([
      { kind: "user", text: "Hi" },
      { kind: "assistant", text: "Hello" },
      { kind: "assistant", text: "Again" },
    ]);
  });

  it("remembers the conversation id from the first event", () => {
    const state = play([
      { type: "asked", message: "Hi" },
      event({ type: "conversation", id: "c1" }),
    ]);

    expect(state.conversationId).toBe("c1");
  });

  it("starts from a stored conversation", () => {
    const items = [{ kind: "user" as const, text: "Hi" }];

    const state = fresh({ items, conversationId: "c1" });

    expect(state).toMatchObject({ items, conversationId: "c1", left: 12, busy: false, url: null });
  });

  it("shows tool activity with its rows and a proposal as pending", () => {
    const rows = [{ title: "A", detail: "Open", href: "/a" }];

    const state = play([
      event({ type: "tool", name: "t", label: "Searched", rows }),
      event({ type: "tool", name: "t", label: "Read" }),
      event(proposal),
    ]);

    expect(state.items.map((item) => item.kind)).toEqual([
      "activity",
      "results",
      "activity",
      "proposal",
    ]);
    expect(state.items.at(-1)).toMatchObject({ status: "pending", id: "p1" });
  });

  it("shows a notice on an error", () => {
    const state = play([
      { type: "asked", message: "Hi" },
      event({ type: "text", delta: "Half" }),
      event({ type: "error", reason: "max_tokens" }),
    ]);

    expect(state.items.at(-1)).toEqual({
      kind: "notice",
      text: "The reply was cut off. Try a narrower question.",
    });
  });

  it("marks a confirmed proposal done with its link and a cancelled one cancelled", () => {
    const state = play([
      event(proposal),
      event({ ...proposal, id: "p2" }),
      { type: "confirming", index: 0 },
      { type: "confirmed", index: 0, href: "/t/1" },
      { type: "cancelled", index: 1 },
    ]);

    expect(state.items[0]).toMatchObject({ status: "done", href: "/t/1" });
    expect(state.items[1]).toMatchObject({ status: "cancelled" });
  });

  it("cancels a proposal that is waiting for the cancel call", () => {
    const state = play([
      event(proposal),
      { type: "confirming", index: 0 },
      { type: "cancelled", index: 0 },
    ]);

    expect(state.items[0]).toMatchObject({ status: "cancelled" });
  });

  it("does not cancel a proposal that is already done", () => {
    const state = play([
      event(proposal),
      { type: "confirming", index: 0 },
      { type: "confirmed", index: 0, href: "/t/1" },
      { type: "cancelled", index: 0 },
    ]);

    expect(state.items[0]).toMatchObject({ status: "done" });
  });

  it("shows the address of a new chat once its id arrives, and not for a stored one", () => {
    const created = play([
      { type: "asked", message: "Hi" },
      event({ type: "conversation", id: "c1" }),
    ]);
    const stored = play(
      [{ type: "asked", message: "Again" }, event({ type: "conversation", id: "c1" })],
      fresh({ conversationId: "c1" }),
    );

    expect(created.url).toBe(`${base}/c1`);
    expect(stored.url).toBeNull();
  });

  it("goes back to the new-chat address and forgets the conversation after a refusal in a new chat", () => {
    const state = play([
      { type: "asked", message: "Hi" },
      event({ type: "conversation", id: "c1" }),
      event({ type: "error", reason: "refusal" }),
      { type: "settled" },
    ]);

    expect(state.conversationId).toBeNull();
    expect(state.url).toBe(base);
    expect(state.refresh).toBe(false);
  });

  it("keeps a stored conversation and its address after a refusal", () => {
    const state = play(
      [
        { type: "asked", message: "Hi" },
        event({ type: "conversation", id: "c1" }),
        event({ type: "error", reason: "refusal" }),
        { type: "settled" },
      ],
      fresh({ conversationId: "c1" }),
    );

    expect(state.conversationId).toBe("c1");
    expect(state.url).toBeNull();
    expect(state.refresh).toBe(true);
  });

  it("refreshes once the turn is idle, only after a conversation event", () => {
    const streaming = play([
      { type: "asked", message: "Hi" },
      event({ type: "conversation", id: "c1" }),
      event({ type: "done" }),
    ]);
    const refused = play([
      { type: "asked", message: "Hi" },
      { type: "refused", refusal: "rate_limited" },
      { type: "settled" },
    ]);

    expect(streaming).toMatchObject({ busy: true, refresh: false });
    expect(chatReducer(streaming, { type: "settled", epoch: streaming.epoch })).toMatchObject({
      busy: false,
      refresh: true,
    });
    expect(refused).toMatchObject({ busy: false, refresh: false });
  });

  it("clears the refresh when the next question is asked", () => {
    const state = play([
      { type: "asked", message: "Hi" },
      event({ type: "conversation", id: "c1" }),
      { type: "settled" },
      { type: "asked", message: "More" },
    ]);

    expect(state.refresh).toBe(false);
  });

  it("takes the left count from the response, or keeps it without a header", () => {
    expect(play([{ type: "accepted", left: 7 }]).left).toBe(7);
    expect(play([{ type: "accepted", left: null }]).left).toBe(12);
  });

  it("takes the question back, shows no notice and locks at the limit", () => {
    const state = play([
      { type: "asked", message: "Hi" },
      { type: "refused", refusal: "limit" },
      { type: "settled" },
    ]);

    expect(state).toMatchObject({ items: [], draft: "Hi", left: 0, busy: false, refresh: true });
  });

  it("shows a notice for other refusals", () => {
    const state = play([
      { type: "asked", message: "Hi" },
      { type: "refused", refusal: "rate_limited" },
    ]);

    expect(state.items.at(-1)).toMatchObject({ kind: "notice" });
  });

  it("marks a confirm lost to the network as not completed", () => {
    const state = play([
      event(proposal),
      { type: "confirming", index: 0 },
      { type: "unfinished", index: 0 },
    ]);

    expect(state.items[0]).toMatchObject({ status: "unfinished" });
  });

  describe("the conversation the page shows", () => {
    const items = [{ kind: "user" as const, text: "Old" }];

    it("opens another conversation with a clean state, keeping the base and the messages left", () => {
      const state = play(
        [
          { type: "typed", text: "draft" },
          { type: "asked", message: "More" },
          { type: "shown", conversationId: "c2", items },
        ],
        fresh({ conversationId: "c1" }),
      );

      expect(state).toMatchObject({
        conversationId: "c2",
        shown: "c2",
        items,
        base,
        left: 12,
        draft: "",
        busy: false,
        url: null,
        refresh: false,
      });
      expect(state.epoch).toBe(1);
    });

    it("keeps the chat when the page catches up with the conversation the chat created", () => {
      const state = play([
        { type: "asked", message: "Hi" },
        event({ type: "conversation", id: "c1" }),
        { type: "typed", text: "next question" },
        { type: "shown", conversationId: "c1", items: [] },
      ]);

      expect(state).toMatchObject({ conversationId: "c1", shown: "c1", draft: "next question" });
      expect(state.items).toEqual([{ kind: "user", text: "Hi" }]);
      expect(state.epoch).toBe(0);
    });

    it("keeps a chat that holds a conversation the page has not shown yet when the page shows none", () => {
      const state = play([
        { type: "asked", message: "Hi" },
        event({ type: "conversation", id: "c1" }),
        { type: "shown", conversationId: null, items: [] },
      ]);

      expect(state).toMatchObject({ conversationId: "c1", shown: null, epoch: 0 });
      expect(state.items).toEqual([{ kind: "user", text: "Hi" }]);
    });

    it("keeps a chat that has no conversation, such as a refused new chat, when the page shows none", () => {
      const state = play([
        { type: "asked", message: "Hi" },
        event({ type: "error", reason: "refusal" }),
        { type: "shown", conversationId: null, items: [] },
      ]);

      expect(state.items).toHaveLength(2);
      expect(state.epoch).toBe(0);
    });

    it("starts over when the page leaves the conversation it showed for the new-chat address", () => {
      const state = play(
        [
          { type: "typed", text: "draft" },
          { type: "shown", conversationId: null, items: [] },
        ],
        fresh({ conversationId: "c1", items: [{ kind: "user", text: "Old" }] }),
      );

      expect(state).toMatchObject({
        items: [],
        conversationId: null,
        shown: null,
        draft: "",
        base,
        epoch: 1,
      });
    });

    it("starts over after the page caught up with a conversation the chat created, then shows none", () => {
      const state = play([
        { type: "asked", message: "Hi" },
        event({ type: "conversation", id: "c1" }),
        { type: "shown", conversationId: "c1", items: [] },
        { type: "shown", conversationId: null, items: [] },
      ]);

      expect(state).toMatchObject({ items: [], conversationId: null, epoch: 1 });
    });

    it("starts over on reset but remembers what the page shows", () => {
      const state = play(
        [{ type: "asked", message: "Hi" }, { type: "typed", text: "x" }, { type: "reset" }],
        fresh({ conversationId: "c1" }),
      );

      expect(state).toMatchObject({
        items: [],
        conversationId: null,
        draft: "",
        busy: false,
        shown: "c1",
        left: null,
        epoch: 1,
      });
    });
  });

  describe("an abandoned reply", () => {
    const abandoned = () =>
      play([
        { type: "asked", message: "slow" },
        event({ type: "conversation", id: "c1" }),
        { type: "reset" },
      ]);

    it("changes nothing in the chat that replaced it", () => {
      const before = abandoned();
      const late: ChatAction[] = [
        { type: "accepted", epoch: 0, left: 3 },
        { type: "event", epoch: 0, event: { type: "text", delta: "late" } },
        { type: "event", epoch: 0, event: { type: "error", reason: "refusal" } },
        { type: "refused", epoch: 0, refusal: "limit" },
        { type: "failed", epoch: 0 },
        { type: "confirmed", epoch: 0, index: 0, href: "/x" },
      ];

      expect(late.reduce(chatReducer, before)).toEqual(before);
    });

    it("still asks for a refresh when it ends, so the list shows its conversation", () => {
      const state = chatReducer(abandoned(), { type: "settled", epoch: 0 });

      expect(state).toMatchObject({ refresh: true, items: [], busy: false });
    });
  });

  it("keeps what is typed in the draft", () => {
    expect(play([{ type: "typed", text: "Hel" }]).draft).toBe("Hel");
  });

  it("marks a failed confirm with its message", () => {
    const failed = play([event(proposal), { type: "rejected", index: 0, message: "Nope" }]);

    expect(failed.items[0]).toMatchObject({ status: "failed", message: "Nope" });
  });
});

describe("confirmErrorText", () => {
  const copy = {
    starters: [],
    placeholder: "",
    emptyState: "",
    linkLabel: "",
    confirmErrors: { not_found: "Gone.", not_permitted: "Not yours." },
  };

  it("takes the domain's wording for the domain's errors", () => {
    expect(confirmErrorText("not_found", copy)).toBe("Gone.");
    expect(confirmErrorText("not_permitted", copy)).toBe("Not yours.");
    expect(confirmErrorText("invalid", copy)).toBe(
      "This proposal has expired or was already used.",
    );
    expect(confirmErrorText("failed", copy)).toMatch(/could not be made/);
  });
});
