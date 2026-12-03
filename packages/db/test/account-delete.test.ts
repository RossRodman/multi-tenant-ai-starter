import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { createSessionlessClient } from "../src";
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

async function createOrg(creator: User) {
  const slug = unique("acct");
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

const addMember = (orgId: string, user: User, role: "owner" | "admin" | "member") =>
  db.query("insert into public.memberships values ($1, $2, $3)", [orgId, user.id, role]);

const userExists = async (id: string) =>
  (await db.query("select 1 from auth.users where id = $1", [id])).rowCount === 1;

const remove = (user: User) => user.client.rpc("delete_account");

beforeAll(async () => {
  await db.connect();
});

afterAll(async () => {
  await db.query("delete from public.organizations where id = any ($1)", [orgIds]);
  for (const user of users) await deleteUser(user.id);
  await db.end();
});

describe("delete_account", () => {
  it("is refused with OW001 for the sole owner and changes nothing", async () => {
    const owner = await newUser("acct-owner");
    const orgId = await createOrg(owner);
    const result = await remove(owner);
    expect(result.error?.code).toBe("OW001");
    expect(await userExists(owner.id)).toBe(true);
    const { rowCount } = await db.query(
      "select 1 from public.memberships where organization_id = $1 and user_id = $2",
      [orgId, owner.id],
    );
    expect(rowCount).toBe(1);
  });

  it("deletes a co-owner and a member, with their memberships", async () => {
    const owner = await newUser("acct-owner");
    const co = await newUser("acct-co");
    const member = await newUser("acct-member");
    const orgId = await createOrg(owner);
    await addMember(orgId, co, "owner");
    await addMember(orgId, member, "member");

    expect((await remove(co)).error).toBeNull();
    expect((await remove(member)).error).toBeNull();
    expect(await userExists(co.id)).toBe(false);
    expect(await userExists(member.id)).toBe(false);
    const { rows } = await db.query<{ user_id: string }>(
      "select user_id from public.memberships where organization_id = $1",
      [orgId],
    );
    expect(rows.map((row) => row.user_id)).toEqual([owner.id]);
  });

  it("keeps invitations sent by the deleted user, without the inviter id", async () => {
    const owner = await newUser("acct-owner");
    const co = await newUser("acct-co");
    const orgId = await createOrg(owner);
    await addMember(orgId, co, "owner");
    const invited = await co.client
      .from("invitations")
      .insert({ organization_id: orgId, email: `${unique("to")}@example.com`, role: "member" })
      .select("id")
      .single();
    expect(invited.error).toBeNull();

    expect((await remove(co)).error).toBeNull();
    const { rows } = await db.query<{ invited_by: string | null; invited_by_email: string }>(
      "select invited_by, invited_by_email from public.invitations where id = $1",
      [invited.data?.id],
    );
    expect(rows[0]).toEqual({ invited_by: null, invited_by_email: co.email });
  });

  it("acts only on the caller", async () => {
    const first = await newUser("acct-first");
    const second = await newUser("acct-second");
    expect((await remove(first)).error).toBeNull();
    expect(await userExists(first.id)).toBe(false);
    expect(await userExists(second.id)).toBe(true);
  });

  it("is refused for anon", async () => {
    const result = await anonClient().rpc("delete_account");
    expect(result.error?.code).toBe("42501");
  });

  it("invalidates the refresh token of the deleted user", async () => {
    const user = await newUser("acct-token");
    const session = (await user.client.auth.getSession()).data.session;
    if (!session) throw new Error("no session");
    expect((await remove(user)).error).toBeNull();

    const fresh = createSessionlessClient({ url: env.url, key: env.publishableKey });
    const refreshed = await fresh.auth.refreshSession({ refresh_token: session.refresh_token });
    expect(refreshed.data.session).toBeNull();
    expect(refreshed.error).not.toBeNull();
  });
});
