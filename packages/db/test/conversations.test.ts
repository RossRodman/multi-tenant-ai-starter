import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import type { Json } from "../src";
import { env } from "./env";
import { anonClient, createUser, deleteUser, unique } from "./users";

type User = Awaited<ReturnType<typeof createUser>>;

const db = new pg.Client({ connectionString: env.dbUrl });
const orgIds: string[] = [];
const users: User[] = [];

async function newUser(label: string) {
  const user = await createUser(label);
  users.push(user);
  return user;
}

async function newOrg(creator: User) {
  const slug = unique("conv");
  const { error } = await creator.client
    .from("organizations")
    .insert({ name: `Org ${slug}`, slug });
  if (error) throw error;
  const { rows } = await db.query<{ id: string }>(
    "select id from public.organizations where slug = $1",
    [slug],
  );
  const id = rows[0]?.id;
  if (!id) throw new Error("organization not created");
  orgIds.push(id);
  return id;
}

const join = (organizationId: string, user: User, role: "admin" | "member" = "member") =>
  db.query(
    `insert into public.memberships (organization_id, user_id, role) values ($1, $2, $3)
     on conflict (organization_id, user_id) do update set role = excluded.role`,
    [organizationId, user.id, role],
  );

const leave = (organizationId: string, user: User) =>
  db.query("delete from public.memberships where organization_id = $1 and user_id = $2", [
    organizationId,
    user.id,
  ]);

async function newConversation(author: User, organizationId: string) {
  const { data, error } = await author.client
    .from("conversations")
    .insert({ organization_id: organizationId, title: "Open tickets" })
    .select("id")
    .single();
  if (error) throw error;
  return data.id;
}

async function addMessage(author: User, conversationId: string) {
  const { error } = await author.client
    .from("conversation_messages")
    .insert({ conversation_id: conversationId, role: "user", content: "Which tickets are open?" });
  if (error) throw error;
}

async function addProposal(author: User, conversationId: string, toolUseId = "toolu_1") {
  const { data, error } = await author.client
    .from("assistant_proposals")
    .insert({
      conversation_id: conversationId,
      tool_use_id: toolUseId,
      tool: "update_ticket",
      input: { id: "t1", status: "closed" },
      summary: "Close ticket",
      fields: [],
      confirm_label: "Close ticket",
    })
    .select("id")
    .single();
  if (error) throw error;
  return data.id;
}

async function status(proposalId: string) {
  const { rows } = await db.query<{ status: string; href: string | null; decided: boolean }>(
    "select status, href, decided_at is not null as decided from public.assistant_proposals where id = $1",
    [proposalId],
  );
  return rows[0];
}

const claim = (user: User, proposalId: string, organizationId: string) =>
  user.client.rpc("claim_proposal", { proposal_id: proposalId, organization_id: organizationId });

const expire = (proposalId: string) =>
  db.query(
    "update public.assistant_proposals set expires_at = now() - interval '1 minute' where id = $1",
    [proposalId],
  );

interface Fixture {
  org: string;
  author: User;
  colleague: User;
  owner: User;
  outsider: User;
  conversation: string;
  proposal: string;
}

async function fixture(): Promise<Fixture> {
  const owner = await newUser("conv-owner");
  const author = await newUser("conv-author");
  const colleague = await newUser("conv-colleague");
  const outsider = await newUser("conv-outsider");
  const org = await newOrg(owner);
  await join(org, author);
  await join(org, colleague);
  await newOrg(outsider);
  const conversation = await newConversation(author, org);
  await addMessage(author, conversation);
  const proposal = await addProposal(author, conversation);
  return { org, author, colleague, owner, outsider, conversation, proposal };
}

beforeAll(async () => {
  await db.connect();
});

afterAll(async () => {
  await db.query("delete from public.organizations where id = any ($1)", [orgIds]);
  for (const { id } of users) await deleteUser(id);
  await db.end();
});

const TABLES = ["conversations", "conversation_messages", "assistant_proposals"] as const;

describe("author only", () => {
  it.each(TABLES)("shows %s to the author and to nobody else", async (table) => {
    const f = await fixture();

    const visible = async (client: { from: User["client"]["from"] }) =>
      (await client.from(table).select("*")).data?.length ?? 0;

    expect(await visible(f.author.client)).toBe(1);
    expect(await visible(f.colleague.client)).toBe(0);
    expect(await visible(f.owner.client)).toBe(0);
    expect(await visible(f.outsider.client)).toBe(0);
    expect((await anonClient().from(table).select("*")).error).not.toBeNull();
  });

  it("refuses inserts into another user's conversation", async () => {
    const f = await fixture();

    for (const intruder of [f.colleague, f.owner, f.outsider]) {
      const message = await intruder.client
        .from("conversation_messages")
        .insert({ conversation_id: f.conversation, role: "user", content: "hi" });
      const proposal = await intruder.client.from("assistant_proposals").insert({
        conversation_id: f.conversation,
        tool_use_id: "toolu_x",
        tool: "update_ticket",
        input: {},
        summary: "x",
        fields: [],
        confirm_label: "x",
      });
      expect(message.error?.code).toBe("42501");
      expect(proposal.error?.code).toBe("42501");
    }
    const { rows } = await db.query<{ count: string }>(
      "select count(*) from public.conversation_messages where conversation_id = $1",
      [f.conversation],
    );
    expect(rows[0]?.count).toBe("1");
  });

  it("refuses a conversation in an organization the user is not in", async () => {
    const f = await fixture();

    const { error } = await f.outsider.client
      .from("conversations")
      .insert({ organization_id: f.org, title: "Sneaky" });

    expect(error?.code).toBe("42501");
  });

  it("lets only the author delete a conversation", async () => {
    const f = await fixture();

    for (const intruder of [f.colleague, f.owner, f.outsider]) {
      await intruder.client.from("conversations").delete().eq("id", f.conversation);
    }
    expect((await f.author.client.from("conversations").select("id")).data).toHaveLength(1);

    const { error } = await f.author.client.from("conversations").delete().eq("id", f.conversation);
    expect(error).toBeNull();
    const { rows } = await db.query<{ conversations: string; messages: string; proposals: string }>(
      `select
         (select count(*) from public.conversations where id = $1) as conversations,
         (select count(*) from public.conversation_messages where conversation_id = $1) as messages,
         (select count(*) from public.assistant_proposals where conversation_id = $1) as proposals`,
      [f.conversation],
    );
    expect(rows[0]).toEqual({ conversations: "0", messages: "0", proposals: "0" });
  });

  it("refuses anon every write", async () => {
    const f = await fixture();
    const anon = anonClient();

    expect(
      (await anon.from("conversations").insert({ organization_id: f.org, title: "x" })).error,
    ).not.toBeNull();
    expect(
      (await anon.from("conversations").delete().eq("id", f.conversation)).error,
    ).not.toBeNull();
  });
});

describe("former members", () => {
  it("hides the conversations of an author who left and shows them again on rejoining", async () => {
    const f = await fixture();

    await leave(f.org, f.author);
    for (const table of TABLES) {
      expect((await f.author.client.from(table).select("*")).data).toEqual([]);
    }
    const { rows } = await db.query<{ count: string }>(
      "select count(*) from public.conversations where id = $1",
      [f.conversation],
    );
    expect(rows[0]?.count).toBe("1");
    expect(
      (
        await f.author.client
          .from("conversation_messages")
          .insert({ conversation_id: f.conversation, role: "user", content: "still here?" })
      ).error?.code,
    ).toBe("42501");

    await join(f.org, f.author);
    expect((await f.author.client.from("conversations").select("id")).data).toHaveLength(1);
    expect((await f.author.client.from("assistant_proposals").select("id")).data).toHaveLength(1);
  });

  it("deletes conversations, messages and proposals with the organization", async () => {
    const f = await fixture();

    await db.query("delete from public.organizations where id = $1", [f.org]);

    const { rows } = await db.query<{ count: string }>(
      `select (
         (select count(*) from public.conversations where id = $1) +
         (select count(*) from public.conversation_messages where conversation_id = $1) +
         (select count(*) from public.assistant_proposals where conversation_id = $1)
       )::text as count`,
      [f.conversation],
    );
    expect(rows[0]?.count).toBe("0");
  });
});

describe("no updates", () => {
  it.each(TABLES)("denies update on %s to authenticated and anon", async (table) => {
    const f = await fixture();
    const column =
      table === "conversations" ? "title" : table === "conversation_messages" ? "role" : "status";
    const value =
      table === "conversations"
        ? "Renamed"
        : table === "conversation_messages"
          ? "assistant"
          : "confirmed";

    const own = await f.author.client
      .from(table)
      .update({ [column]: value } as never)
      .not("id", "is", null);
    const anon = await anonClient()
      .from(table)
      .update({ [column]: value } as never)
      .not("id", "is", null);

    expect(own.error?.code).toBe("42501");
    expect(anon.error).not.toBeNull();
  });

  it("denies insert of status, href, expires_at and a foreign user_id", async () => {
    const f = await fixture();
    const base = {
      conversation_id: f.conversation,
      tool_use_id: "toolu_forged",
      tool: "update_ticket",
      input: {},
      summary: "x",
      fields: [],
      confirm_label: "x",
    };

    for (const extra of [
      { status: "confirmed" },
      { href: "/o/x" },
      { expires_at: "2099-01-01T00:00:00Z" },
    ]) {
      const { error } = await f.author.client
        .from("assistant_proposals")
        .insert({ ...base, ...extra });
      expect(error?.code).toBe("42501");
    }
    const { error } = await f.author.client
      .from("conversations")
      .insert({ organization_id: f.org, title: "Forged", user_id: f.colleague.id });
    expect(error?.code).toBe("42501");
  });

  it("keeps titles between 1 and 60 characters", async () => {
    const f = await fixture();

    for (const title of ["", "x".repeat(61)]) {
      const { error } = await f.author.client
        .from("conversations")
        .insert({ organization_id: f.org, title });
      expect(error?.code).toBe("23514");
    }
  });
});

describe("conversation_messages", () => {
  it("only accepts string or array content and objects as activity", async () => {
    const f = await fixture();
    const insert = (row: { content: NonNullable<Json>; activity?: Json }) =>
      f.author.client
        .from("conversation_messages")
        .insert({ conversation_id: f.conversation, role: "assistant", ...row });

    expect((await insert({ content: { text: "x" } })).error?.code).toBe("23514");
    expect((await insert({ content: "ok", activity: [] })).error?.code).toBe("23514");
    expect((await insert({ content: "x".repeat(100_001) })).error?.code).toBe("23514");
    expect(
      (await insert({ content: [{ type: "text", text: "ok" }], activity: {} })).error,
    ).toBeNull();
  });

  it("moves the conversation's updated_at when a message is added", async () => {
    const f = await fixture();
    await db.query(
      "update public.conversations set updated_at = now() - interval '1 day' where id = $1",
      [f.conversation],
    );

    await addMessage(f.author, f.conversation);

    const { rows } = await db.query<{ recent: boolean }>(
      "select updated_at > now() - interval '1 minute' as recent from public.conversations where id = $1",
      [f.conversation],
    );
    expect(rows[0]?.recent).toBe(true);
  });
});

describe("proposal status", () => {
  it("starts pending with an expiry about 15 minutes ahead", async () => {
    const f = await fixture();

    const { rows } = await db.query<{ status: string; minutes: number }>(
      "select status, extract(epoch from expires_at - created_at) / 60 as minutes from public.assistant_proposals where id = $1",
      [f.proposal],
    );

    expect(rows[0]?.status).toBe("pending");
    expect(Math.round(rows[0]?.minutes ?? 0)).toBe(15);
  });

  it("claims a pending proposal once and returns its tool and input", async () => {
    const f = await fixture();

    const first = await claim(f.author, f.proposal, f.org);
    const second = await claim(f.author, f.proposal, f.org);

    expect(first.data).toEqual([{ tool: "update_ticket", input: { id: "t1", status: "closed" } }]);
    expect(second.data).toEqual([]);
    expect((await status(f.proposal))?.status).toBe("confirming");
  });

  it("lets exactly one of two parallel claims win", async () => {
    const f = await fixture();

    const results = await Promise.all([
      claim(f.author, f.proposal, f.org),
      claim(f.author, f.proposal, f.org),
      claim(f.author, f.proposal, f.org),
    ]);

    expect(results.filter((result) => result.data?.length === 1)).toHaveLength(1);
  });

  it("does not claim an expired, cancelled or foreign proposal, or one in another organization", async () => {
    const f = await fixture();
    const expired = await addProposal(f.author, f.conversation, "toolu_expired");
    await expire(expired);
    const cancelled = await addProposal(f.author, f.conversation, "toolu_cancelled");
    await f.author.client.rpc("cancel_proposal", { proposal_id: cancelled });
    const otherOrg = await newOrg(f.author);

    expect((await claim(f.author, expired, f.org)).data).toEqual([]);
    expect((await claim(f.author, cancelled, f.org)).data).toEqual([]);
    expect((await claim(f.author, f.proposal, otherOrg)).data).toEqual([]);
    for (const intruder of [f.colleague, f.owner, f.outsider]) {
      expect((await claim(intruder, f.proposal, f.org)).data).toEqual([]);
    }
    expect(
      (
        await anonClient().rpc("claim_proposal", {
          proposal_id: f.proposal,
          organization_id: f.org,
        })
      ).error,
    ).not.toBeNull();
    expect((await status(f.proposal))?.status).toBe("pending");
  });

  it("does not claim after the author left the organization", async () => {
    const f = await fixture();
    await leave(f.org, f.author);

    expect((await claim(f.author, f.proposal, f.org)).data).toEqual([]);
    expect((await status(f.proposal))?.status).toBe("pending");
  });

  it("finishes only a confirming proposal, once", async () => {
    const f = await fixture();
    const finish = (user: User, succeeded: boolean, href?: string) =>
      user.client.rpc("finish_proposal", { proposal_id: f.proposal, succeeded, href });

    await finish(f.author, true, "/o/acme/tickets/1");
    expect((await status(f.proposal))?.status).toBe("pending");

    await claim(f.author, f.proposal, f.org);
    await finish(f.colleague, true, "/o/acme/tickets/1");
    expect((await status(f.proposal))?.status).toBe("confirming");

    await finish(f.author, true, "/o/acme/tickets/1");
    expect(await status(f.proposal)).toEqual({
      status: "confirmed",
      href: "/o/acme/tickets/1",
      decided: true,
    });

    await finish(f.author, false);
    expect((await status(f.proposal))?.status).toBe("confirmed");
  });

  it("marks a failed proposal without a link", async () => {
    const f = await fixture();
    await claim(f.author, f.proposal, f.org);

    await f.author.client.rpc("finish_proposal", {
      proposal_id: f.proposal,
      succeeded: false,
      href: "/o/acme/tickets/1",
    });

    expect(await status(f.proposal)).toEqual({ status: "failed", href: null, decided: true });
  });

  it("rejects links that leave the app", async () => {
    const f = await fixture();

    for (const href of [
      "https://evil.example",
      "//evil.example",
      "/\\evil.example",
      "javascript:1",
    ]) {
      await claim(f.author, f.proposal, f.org);
      const { error } = await f.author.client.rpc("finish_proposal", {
        proposal_id: f.proposal,
        succeeded: true,
        href,
      });
      expect(error?.code).toBe("23514");
      expect((await status(f.proposal))?.status).toBe("confirming");
      await db.query("update public.assistant_proposals set status = 'pending' where id = $1", [
        f.proposal,
      ]);
    }
  });

  it("cancels a pending proposal only for its author, and never after a decision", async () => {
    const f = await fixture();
    const cancel = (user: User, id = f.proposal) =>
      user.client.rpc("cancel_proposal", { proposal_id: id });

    expect((await cancel(f.colleague)).data).toBe(false);
    expect((await cancel(f.outsider)).data).toBe(false);
    expect((await status(f.proposal))?.status).toBe("pending");

    expect((await cancel(f.author)).data).toBe(true);
    expect((await cancel(f.author)).data).toBe(false);
    expect((await claim(f.author, f.proposal, f.org)).data).toEqual([]);

    const confirmed = await addProposal(f.author, f.conversation, "toolu_confirmed");
    await claim(f.author, confirmed, f.org);
    await f.author.client.rpc("finish_proposal", {
      proposal_id: confirmed,
      succeeded: true,
    });
    expect((await cancel(f.author, confirmed)).data).toBe(false);
    expect((await status(confirmed))?.status).toBe("confirmed");
  });

  it("rejects a second proposal for the same tool call", async () => {
    const f = await fixture();

    const { error } = await f.author.client.from("assistant_proposals").insert({
      conversation_id: f.conversation,
      tool_use_id: "toolu_1",
      tool: "update_ticket",
      input: {},
      summary: "x",
      fields: [],
      confirm_label: "x",
    });

    expect(error?.code).toBe("23505");
  });
});

describe("grants", () => {
  it("gives anon nothing and authenticated no update or truncate", async () => {
    const { rows } = await db.query<{
      table: string;
      anon: boolean;
      update: boolean;
      truncate: boolean;
    }>(
      `select c.relname as table,
              has_any_column_privilege('anon', c.oid, 'select, insert, update') as anon,
              has_any_column_privilege('authenticated', c.oid, 'update') as update,
              has_table_privilege('authenticated', c.oid, 'truncate') as truncate
       from pg_class c
       where c.oid = any (array['public.conversations'::regclass, 'public.conversation_messages'::regclass, 'public.assistant_proposals'::regclass])
       order by c.relname`,
    );

    expect(rows).toEqual(
      ["assistant_proposals", "conversation_messages", "conversations"].map((table) => ({
        table,
        anon: false,
        update: false,
        truncate: false,
      })),
    );
  });
});
