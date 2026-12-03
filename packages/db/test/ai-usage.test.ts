import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { createSessionlessClient } from "../src";
import { env } from "./env";
import { anonClient, createUser, deleteUser, unique } from "./users";

type User = Awaited<ReturnType<typeof createUser>>;

const LIMIT_REACHED = "AL001";
const NOT_A_MEMBER = "42501";

const db = new pg.Client({ connectionString: env.dbUrl });
const service = createSessionlessClient({ url: env.url, key: env.secretKey });
const orgIds: string[] = [];
const users: User[] = [];

async function newUser(label: string) {
  const user = await createUser(label);
  users.push(user);
  return user;
}

async function newOrg(creator: User) {
  const slug = unique("ai");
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

async function subscribe(organizationId: string, plan: "pro" | "team") {
  const { error } = await service.from("subscriptions").insert({
    id: `sub_${crypto.randomUUID().replaceAll("-", "")}`,
    organization_id: organizationId,
    plan,
    interval: "month",
    status: "active",
  });
  if (error) throw error;
}

const reserve = (user: User, organizationId: string) =>
  user.client.rpc("reserve_ai_message", { organization_id: organizationId });

async function reserveMany(user: User, organizationId: string, count: number) {
  const results = await Promise.all(
    Array.from({ length: count }, () => reserve(user, organizationId)),
  );
  return {
    ok: results.filter((result) => result.error === null),
    limited: results.filter((result) => result.error?.code === LIMIT_REACHED),
  };
}

beforeAll(async () => {
  await db.connect();
});

afterAll(async () => {
  await db.query("delete from public.organizations where id = any ($1)", [orgIds]);
  for (const { id } of users) await deleteUser(id);
  await db.end();
});

describe("reserve_ai_message", () => {
  it("counts one message per call and returns how many are left", async () => {
    const owner = await newUser("ai-count");
    const org = await newOrg(owner);

    expect((await reserve(owner, org)).data).toBe(49);
    expect((await reserve(owner, org)).data).toBe(48);
  });

  it("lets exactly the limit through when 60 calls race on a Free organization", async () => {
    const owner = await newUser("ai-race");
    const org = await newOrg(owner);

    const { ok, limited } = await reserveMany(owner, org, 60);

    expect(ok).toHaveLength(50);
    expect(limited).toHaveLength(10);
  });

  it.each([
    ["pro", 1000],
    ["team", 5000],
  ] as const)("uses the %s limit", async (plan, limit) => {
    const owner = await newUser(`ai-${plan}`);
    const org = await newOrg(owner);
    await subscribe(org, plan);

    expect((await reserve(owner, org)).data).toBe(limit - 1);
  });

  it("starts the next UTC month at one and leaves earlier months alone", async () => {
    const owner = await newUser("ai-month");
    const org = await newOrg(owner);
    await db.query(
      `insert into private.ai_usage (organization_id, period, used)
       values ($1, (date_trunc('month', now() at time zone 'utc') - interval '1 month')::date, 50)`,
      [org],
    );

    expect((await reserve(owner, org)).data).toBe(49);

    const { rows } = await db.query<{ used: number }>(
      "select used from private.ai_usage where organization_id = $1 order by period",
      [org],
    );
    expect(rows.map((row) => row.used)).toEqual([50, 1]);
  });

  it("rejects a user who is not a member", async () => {
    const owner = await newUser("ai-owner");
    const outsider = await newUser("ai-outsider");
    const org = await newOrg(owner);

    const result = await reserve(outsider, org);

    expect(result.error?.code).toBe(NOT_A_MEMBER);
    const { rowCount } = await db.query(
      "select 1 from private.ai_usage where organization_id = $1",
      [org],
    );
    expect(rowCount).toBe(0);
  });

  it("rejects anon", async () => {
    const owner = await newUser("ai-anon");
    const org = await newOrg(owner);

    const result = await anonClient().rpc("reserve_ai_message", { organization_id: org });

    expect(result.error).not.toBeNull();
    expect(result.data).toBeNull();
  });
});

describe("ai_usage_for", () => {
  it("shows a member the usage and the plan limit", async () => {
    const owner = await newUser("ai-usage");
    const org = await newOrg(owner);
    await reserve(owner, org);
    await reserve(owner, org);

    const { data, error } = await owner.client.rpc("ai_usage_for", { organization_id: org });

    expect(error).toBeNull();
    expect(data).toEqual([
      { used: 2, message_limit: 50, period: expect.stringMatching(/^\d{4}-\d{2}-01$/) as string },
    ]);
  });

  it("reports zero before the first message", async () => {
    const owner = await newUser("ai-usage-zero");
    const org = await newOrg(owner);

    const { data } = await owner.client.rpc("ai_usage_for", { organization_id: org });

    expect(data?.[0]).toMatchObject({ used: 0, message_limit: 50 });
  });

  it("returns nothing to a non-member and to anon", async () => {
    const owner = await newUser("ai-usage-owner");
    const outsider = await newUser("ai-usage-outsider");
    const org = await newOrg(owner);
    await reserve(owner, org);

    expect((await outsider.client.rpc("ai_usage_for", { organization_id: org })).data).toEqual([]);
    expect((await anonClient().rpc("ai_usage_for", { organization_id: org })).error).not.toBeNull();
  });
});

describe("private.ai_usage", () => {
  it("has row level security and no grants for the API roles", async () => {
    const { rows } = await db.query<{ rls: boolean; anon: boolean; authenticated: boolean }>(
      `select c.relrowsecurity as rls,
              has_table_privilege('anon', c.oid, 'select, insert, update, delete') as anon,
              has_table_privilege('authenticated', c.oid, 'select, insert, update, delete') as authenticated
       from pg_class c where c.oid = 'private.ai_usage'::regclass`,
    );
    expect(rows).toEqual([{ rls: true, anon: false, authenticated: false }]);
  });
});
