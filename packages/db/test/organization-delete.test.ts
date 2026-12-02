import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { env } from "./env";
import { anonClient, createUser, deleteUser, unique } from "./users";

type User = Awaited<ReturnType<typeof createUser>>;
type Role = "owner" | "admin" | "member";

const db = new pg.Client({ connectionString: env.dbUrl });
const orgIds: string[] = [];
const users: User[] = [];

async function newUser(label: string) {
  const user = await createUser(label);
  users.push(user);
  return user;
}

async function createOrg(creator: User) {
  const slug = unique("del");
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

const addMember = (orgId: string, user: User, role: Role) =>
  db.query("insert into public.memberships values ($1, $2, $3)", [orgId, user.id, role]);

const exists = async (id: string) =>
  (await db.query("select 1 from public.organizations where id = $1", [id])).rowCount === 1;

const count = async (table: string, orgId: string) =>
  (await db.query(`select 1 from ${table} where organization_id = $1`, [orgId])).rowCount;

beforeAll(async () => {
  await db.connect();
});

afterAll(async () => {
  await db.query("delete from public.organizations where id = any ($1)", [orgIds]);
  for (const user of users) await deleteUser(user.id);
  await db.end();
});

describe("organizations_delete", () => {
  it("lets an owner delete and cascades to everything the organization owns", async () => {
    const owner = await newUser("del-owner");
    const co = await newUser("del-co");
    const orgId = await createOrg(owner);
    await addMember(orgId, co, "owner");
    await db.query(
      "insert into public.invitations (organization_id, email, role, invited_by_email) values ($1, 'x@example.com', 'member', 'o@example.com')",
      [orgId],
    );
    await db.query(
      "insert into public.subscriptions (id, organization_id, plan, interval, status) values ($1, $2, 'team', 'month', 'active')",
      [`sub_${orgId}`, orgId],
    );
    await db.query(
      "insert into private.billing_customers (organization_id, stripe_customer_id) values ($1, $2)",
      [orgId, `cus_${orgId}`],
    );

    const { data, error } = await owner.client
      .from("organizations")
      .delete()
      .eq("id", orgId)
      .select("id");
    expect(error).toBeNull();
    expect(data).toHaveLength(1);

    expect(await exists(orgId)).toBe(false);
    for (const table of [
      "public.memberships",
      "public.invitations",
      "public.subscriptions",
      "private.billing_customers",
    ]) {
      expect(await count(table, orgId)).toBe(0);
    }
  });

  it.each(["admin", "member"] as const)("deletes nothing for a %s", async (role) => {
    const owner = await newUser("del-owner");
    const other = await newUser("del-other");
    const orgId = await createOrg(owner);
    await addMember(orgId, other, role);
    const { data } = await other.client.from("organizations").delete().eq("id", orgId).select("id");
    expect(data ?? []).toEqual([]);
    expect(await exists(orgId)).toBe(true);
  });

  it("deletes nothing for a user from another organization", async () => {
    const owner = await newUser("del-owner");
    const outsider = await newUser("del-outsider");
    await createOrg(outsider);
    const orgId = await createOrg(owner);
    const { data } = await outsider.client
      .from("organizations")
      .delete()
      .eq("id", orgId)
      .select("id");
    expect(data ?? []).toEqual([]);
    expect(await exists(orgId)).toBe(true);
  });

  it("is refused for anon", async () => {
    const owner = await newUser("del-owner");
    const orgId = await createOrg(owner);
    const { error } = await anonClient().from("organizations").delete().eq("id", orgId);
    expect(error?.code).toBe("42501");
    expect(await exists(orgId)).toBe(true);
  });
});
