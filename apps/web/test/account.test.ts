import pg from "pg";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import {
  accountDeletionBlockers,
  changePassword,
  deleteAccount,
  updateName,
} from "../src/server/account";
import { createOrganization } from "../src/server/organizations";
import { env } from "./env";
import { PASSWORD, createAdminClient, createEmailClient, createUser, uniqueEmail } from "./harness";

const db = new pg.Client({ connectionString: env.dbUrl });
const users: { id: string }[] = [];
const orgIds: string[] = [];

async function newUser(label: string, name?: string) {
  const user = await createUser(label, name);
  users.push(user);
  return user;
}

async function newOrganization(owner: { client: Parameters<typeof createOrganization>[0] }) {
  const slug = `acct-${crypto.randomUUID().slice(0, 8)}`;
  await createOrganization(owner.client, { name: `Org ${slug}`, slug });
  const { rows } = await db.query<{ id: string }>(
    "select id from public.organizations where slug = $1",
    [slug],
  );
  const id = rows[0]?.id ?? "";
  orgIds.push(id);
  return { id, slug };
}

const canSignIn = async (email: string, password: string) =>
  (await createEmailClient().auth.signInWithPassword({ email, password })).error === null;

beforeAll(async () => {
  await db.connect();
});

afterAll(async () => {
  await db.query("delete from public.organizations where id = any ($1)", [orgIds]);
  for (const { id } of users) await createAdminClient().auth.admin.deleteUser(id);
  await db.end();
});

describe("updateName", () => {
  it("saves the name and puts it into the session claims", async () => {
    const user = await newUser("acct-name");
    expect(await updateName(user.client, "  Ada Lovelace ")).toEqual({
      ok: true,
      name: "Ada Lovelace",
    });
    const { data } = await user.client.auth.getClaims();
    expect(data?.claims.user_metadata?.name).toBe("Ada Lovelace");
  });

  it.each([
    ["empty", ""],
    ["blank", "   "],
    ["too long", "a".repeat(81)],
  ])("rejects a %s name", async (_label, name) => {
    const user = await newUser("acct-name-bad");
    expect(await updateName(user.client, name)).toEqual({ ok: false, error: "invalid_name" });
  });
});

describe("changePassword", () => {
  const next = "a-brand-new-password";

  it("refuses a wrong current password and leaves the password unchanged", async () => {
    const user = await newUser("acct-pw-wrong");
    const result = await changePassword(user.client, createEmailClient(), {
      userId: user.id,
      email: user.email,
      current: "not-the-password",
      next,
    });
    expect(result).toEqual({ ok: false, error: "invalid_current" });
    expect(await canSignIn(user.email, PASSWORD)).toBe(true);
    expect(await canSignIn(user.email, next)).toBe(false);
  });

  it("changes the password and keeps the cookie session", async () => {
    const user = await newUser("acct-pw-ok");
    const result = await changePassword(user.client, createEmailClient(), {
      userId: user.id,
      email: user.email,
      current: PASSWORD,
      next,
    });
    expect(result).toEqual({ ok: true });
    expect(await canSignIn(user.email, PASSWORD)).toBe(false);
    expect(await canSignIn(user.email, next)).toBe(true);
    expect((await user.client.auth.getUser()).error).toBeNull();
  });

  it("ends the user's other sessions", async () => {
    const user = await newUser("acct-pw-others");
    const other = createEmailClient();
    const { data } = await other.auth.signInWithPassword({ email: user.email, password: PASSWORD });
    const refreshToken = data.session?.refresh_token ?? "";
    await changePassword(user.client, createEmailClient(), {
      userId: user.id,
      email: user.email,
      current: PASSWORD,
      next,
    });
    const refreshed = await createEmailClient().auth.refreshSession({
      refresh_token: refreshToken,
    });
    expect(refreshed.error).not.toBeNull();
  });

  it("refuses a short new password before checking the current one", async () => {
    const user = await newUser("acct-pw-short");
    const result = await changePassword(user.client, createEmailClient(), {
      userId: user.id,
      email: user.email,
      current: PASSWORD,
      next: "short",
    });
    expect(result).toEqual({ ok: false, error: "weak_password" });
  });

  it("refuses the 6th attempt within the window", async () => {
    const user = await newUser("acct-pw-limit");
    const attempt = () =>
      changePassword(user.client, createEmailClient(), {
        userId: user.id,
        email: user.email,
        current: "wrong-password",
        next,
      });
    for (let i = 0; i < 5; i++) {
      expect(await attempt()).toEqual({ ok: false, error: "invalid_current" });
    }
    expect(await attempt()).toEqual({ ok: false, error: "rate_limited" });
    expect(await canSignIn(user.email, PASSWORD)).toBe(true);
  });
});

describe("accountDeletionBlockers", () => {
  it("lists only organizations without another owner, with their member counts", async () => {
    const user = await newUser("acct-block");
    const other = await newUser("acct-block-other");
    const alone = await newOrganization(user);
    const shared = await newOrganization(user);
    const joined = await newOrganization(other);
    await db.query("insert into public.memberships values ($1, $2, 'owner')", [
      shared.id,
      other.id,
    ]);
    await db.query("insert into public.memberships values ($1, $2, 'member')", [
      alone.id,
      other.id,
    ]);
    await db.query("insert into public.memberships values ($1, $2, 'member')", [
      joined.id,
      user.id,
    ]);

    const blockers = await accountDeletionBlockers(user.client, user.id);
    expect(blockers).toEqual([
      { organization: { name: `Org ${alone.slug}`, slug: alone.slug }, memberCount: 2 },
    ]);
  });
});

describe("deleteAccount", () => {
  it("does nothing with a wrong email", async () => {
    const user = await newUser("acct-del-wrong");
    expect(await deleteAccount(user.client, user, uniqueEmail("nope"))).toEqual({
      ok: false,
      error: "confirmation",
    });
    expect((await user.client.auth.getUser()).error).toBeNull();
  });

  it("maps the last-owner rule to owns_organizations and keeps everything", async () => {
    const user = await newUser("acct-del-owner");
    const org = await newOrganization(user);
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    expect(await deleteAccount(user.client, user, user.email)).toEqual({
      ok: false,
      error: "owns_organizations",
    });
    const { rowCount } = await db.query("select 1 from public.organizations where id = $1", [
      org.id,
    ]);
    expect(rowCount).toBe(1);
    expect(await canSignIn(user.email, PASSWORD)).toBe(true);
  });

  it("deletes the user and ends the session on a matching email, ignoring case", async () => {
    const user = await newUser("acct-del-ok");
    expect(await deleteAccount(user.client, user, user.email.toUpperCase())).toEqual({ ok: true });
    expect(await canSignIn(user.email, PASSWORD)).toBe(false);
    expect((await user.client.auth.getSession()).data.session).toBeNull();
  });

  it("is rate limited per user", async () => {
    const user = await newUser("acct-del-limit");
    for (let i = 0; i < 5; i++) await deleteAccount(user.client, user, "wrong@example.com");
    expect(await deleteAccount(user.client, user, user.email)).toEqual({
      ok: false,
      error: "rate_limited",
    });
    expect(await canSignIn(user.email, PASSWORD)).toBe(true);
  });
});
