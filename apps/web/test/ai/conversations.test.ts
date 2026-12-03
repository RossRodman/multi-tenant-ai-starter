import type { HistoryMessage } from "@repo/ai";
import { beforeAll, describe, expect, it } from "vitest";

import { conversationsIn } from "../../src/server/ai/conversations";
import { orgFixtures } from "../fixtures";
import type { User } from "../fixtures";

const { db, newUser, newOrg } = orgFixtures();

let alice: User;
let bob: User;
let org: { id: string; slug: string };
let otherOrg: { id: string; slug: string };

const asked: HistoryMessage = { role: "user", content: "Hi" };
const reply = (text: string): HistoryMessage => ({
  role: "assistant",
  content: [{ type: "text", text }],
});

const rowsOf = async (id: string) =>
  (
    await db.query<{ role: string; content: unknown; activity: unknown }>(
      "select role, content, activity from public.conversation_messages where conversation_id = $1 order by id",
      [id],
    )
  ).rows;

const exists = async (id: string) =>
  ((await db.query("select 1 from public.conversations where id = $1", [id])).rowCount ?? 0) > 0;

const mine = () => conversationsIn(alice.client, org.id);

beforeAll(async () => {
  [alice, bob] = await Promise.all([newUser("cv-alice"), newUser("cv-bob")]);
  org = await newOrg(alice, [[bob, "member"]]);
  otherOrg = await newOrg(alice);
});

describe("finding a conversation", () => {
  it("finds the author's conversation in its organization", async () => {
    const created = await mine().create("Printers");

    expect(await mine().find(created.id)).toMatchObject({ id: created.id, title: "Printers" });
  });

  it("answers null for another user, another organization, an unknown id and a non-uuid", async () => {
    const { id } = await mine().create("Private");

    expect(await conversationsIn(bob.client, org.id).find(id)).toBeNull();
    expect(await conversationsIn(alice.client, otherOrg.id).find(id)).toBeNull();
    expect(await mine().find(crypto.randomUUID())).toBeNull();
    expect(await mine().find("../../etc")).toBeNull();
  });
});

describe("recording a turn", () => {
  it("stores the user message first, then what the turn produced, with the activity of read tools", async () => {
    const conversation = await mine().create("Activity");
    const activity = {
      toolu_1: { label: "Searched", rows: [{ title: "A", detail: "Open", href: "/o/x/a" }] },
    };
    const produced: HistoryMessage[] = [
      { role: "assistant", content: [{ type: "tool_use", id: "toolu_1", name: "t", input: {} }] },
      { role: "user", content: [{ type: "tool_result", tool_use_id: "toolu_1", content: "r" }] },
      reply("Found it"),
    ];

    await conversation.record(asked, produced, activity);

    const rows = await rowsOf(conversation.id);
    expect(rows.map((row) => row.role)).toEqual(["user", "assistant", "user", "assistant"]);
    expect(rows[0]).toMatchObject({ content: "Hi", activity: null });
    expect(rows[1]?.activity).toEqual(activity);
    expect(rows[2]?.activity).toBeNull();
    expect(rows[3]?.content).toEqual([{ type: "text", text: "Found it" }]);
  });

  it("keeps only the activity of the tool calls in each message", async () => {
    const conversation = await mine().create("Partial");
    const produced: HistoryMessage[] = [
      { role: "assistant", content: [{ type: "tool_use", id: "a", name: "t", input: {} }] },
    ];

    await conversation.record(asked, produced, { a: { label: "A" }, b: { label: "B" } });

    expect((await rowsOf(conversation.id))[1]?.activity).toEqual({ a: { label: "A" } });
  });

  it("replaces tool results that would exceed the row cap with fixed text", async () => {
    const conversation = await mine().create("Big");
    const produced: HistoryMessage[] = [
      { role: "assistant", content: [{ type: "tool_use", id: "a", name: "t", input: {} }] },
      {
        role: "user",
        content: [{ type: "tool_result", tool_use_id: "a", content: "я".repeat(60_000) }],
      },
      reply("Found it"),
    ];

    await conversation.record(asked, produced, {});

    const rows = await rowsOf(conversation.id);
    expect(rows).toHaveLength(4);
    expect(rows[2]?.content).toEqual([
      { type: "tool_result", tool_use_id: "a", content: "The result was too large to keep." },
    ]);
  });

  it("touches the conversation so it moves to the top of the list", async () => {
    const older = await mine().create("Older");
    await mine().create("Newer");

    await older.record(asked, [reply("Hello")], {});

    expect((await mine().list())[0]?.id).toBe(older.id);
  });
});

describe("loading a conversation", () => {
  it("returns nothing for a conversation created in this turn, without querying", async () => {
    const created = await mine().create("Fresh");

    expect(await created.load()).toEqual({ messages: [], proposals: [] });
  });

  it("returns the stored messages in order and the proposals with a parsed status", async () => {
    const created = await mine().create("Stored");
    await created.record(asked, [reply("Hello")], {});
    await db.query(
      `insert into public.assistant_proposals (id, conversation_id, tool_use_id, tool, input, summary, fields, confirm_label)
       values (gen_random_uuid(), $1, 'toolu_9', 'change', '{}', 'Change it', '[{"label":"Status","value":"closed","from":"open"}]', 'Confirm')`,
      [created.id],
    );

    const found = await mine().find(created.id);
    const { messages, proposals } = (await found?.load()) ?? { messages: [], proposals: [] };

    expect(messages.map(({ message }) => message.role)).toEqual(["user", "assistant"]);
    expect(proposals).toMatchObject([
      {
        toolUseId: "toolu_9",
        status: "pending",
        fields: [{ label: "Status", value: "closed", from: "open" }],
      },
    ]);
  });

  it("fails on a stored message that does not have the expected shape", async () => {
    const created = await mine().create("Broken");
    await db.query(
      "insert into public.conversation_messages (conversation_id, role, content) values ($1, 'user', '[{\"type\":\"image\"}]')",
      [created.id],
    );

    const found = await mine().find(created.id);

    await expect(found?.load()).rejects.toThrow("expected shape");
  });

  it("keeps only the latest 200 messages", async () => {
    const created = await mine().create("Long");
    await db.query(
      `insert into public.conversation_messages (conversation_id, role, content)
       select $1, case when n % 2 = 1 then 'user' else 'assistant' end, to_jsonb('m' || n)
       from generate_series(1, 250) as n`,
      [created.id],
    );

    const { messages } = (await (await mine().find(created.id))?.load()) ?? { messages: [] };

    expect(messages).toHaveLength(200);
    expect(messages.at(-1)?.message.content).toBe("m250");
    expect(messages[0]?.message.content).toBe("m51");
  });
});

describe("discarding a conversation", () => {
  it("removes a conversation created in this turn", async () => {
    const created = await mine().create("Refused");

    await created.discard();

    expect(await exists(created.id)).toBe(false);
  });

  it("leaves a conversation found by id alone", async () => {
    const created = await mine().create("Existing");
    const found = await mine().find(created.id);

    await found?.discard();

    expect(await exists(created.id)).toBe(true);
  });
});

describe("listing and removing", () => {
  it("lists only the user's conversations in the organization, newest first", async () => {
    const own = await mine().create("Mine");
    await conversationsIn(bob.client, org.id).create("Bob's");
    await conversationsIn(alice.client, otherOrg.id).create("Elsewhere");

    const titles = (await mine().list()).map(({ title }) => title);

    expect(titles).toContain("Mine");
    expect(titles).not.toContain("Bob's");
    expect(titles).not.toContain("Elsewhere");
    expect((await mine().list())[0]?.id).toBe(own.id);
  });

  it("removes a conversation with its messages, and only the author's", async () => {
    const created = await mine().create("Doomed");
    await created.record(asked, [reply("Bye")], {});

    await conversationsIn(bob.client, org.id).remove(created.id);
    expect(await exists(created.id)).toBe(true);

    await mine().remove(created.id);
    expect(await exists(created.id)).toBe(false);
    expect(await rowsOf(created.id)).toEqual([]);
  });
});
