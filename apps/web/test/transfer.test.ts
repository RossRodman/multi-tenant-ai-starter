import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { createOrganization } from "../src/server/organizations";
import { transferOwnership } from "../src/server/members";
import { env } from "./env";
import { createAdminClient, createUser } from "./harness";

const db = new pg.Client({ connectionString: env.dbUrl });
const users: { id: string }[] = [];
const orgIds: string[] = [];

async function setup() {
  const [owner, admin, member, outsider] = await Promise.all([
    createUser("tr-owner"),
    createUser("tr-admin"),
    createUser("tr-member"),
    createUser("tr-outsider"),
  ]);
  users.push(owner, admin, member, outsider);
  const slug = `transfer-${crypto.randomUUID().slice(0, 8)}`;
  await createOrganization(owner.client, { name: "Transfer", slug });
  const { rows } = await db.query<{ id: string }>(
    "select id from public.organizations where slug = $1",
    [slug],
  );
  const id = rows[0]?.id ?? "";
  orgIds.push(id);
  await db.query("insert into public.memberships values ($1, $2, 'admin'), ($1, $3, 'member')", [
    id,
    admin.id,
    member.id,
  ]);
  return { owner, admin, member, outsider, id };
}

async function roles(orgId: string) {
  const { rows } = await db.query<{ user_id: string; role: string }>(
    "select user_id, role from public.memberships where organization_id = $1",
    [orgId],
  );
  return new Map(rows.map((row) => [row.user_id, row.role]));
}

beforeAll(async () => {
  await db.connect();
});

afterAll(async () => {
  await db.query("delete from public.organizations where id = any ($1)", [orgIds]);
  for (const { id } of users) await createAdminClient().auth.admin.deleteUser(id);
  await db.end();
});

describe("transferOwnership", () => {
  it("makes the target an owner and the caller an admin", async () => {
    const { owner, member, id } = await setup();
    const result = await transferOwnership(
      owner.client,
      { id, role: "owner" },
      owner.id,
      member.id,
    );
    expect(result).toEqual({ ok: true });
    const after = await roles(id);
    expect(after.get(member.id)).toBe("owner");
    expect(after.get(owner.id)).toBe("admin");
  });

  it("refuses an admin and a member as caller", async () => {
    const { admin, member, id } = await setup();
    for (const [caller, role] of [
      [admin, "admin"],
      [member, "member"],
    ] as const) {
      const result = await transferOwnership(caller.client, { id, role }, caller.id, member.id);
      expect(result).toEqual({ ok: false, error: "forbidden" });
    }
    expect((await roles(id)).get(member.id)).toBe("member");
  });

  it("refuses a target who is an owner, is not a member or is the caller", async () => {
    const { owner, outsider, id } = await setup();
    const org = { id, role: "owner" } as const;
    expect(await transferOwnership(owner.client, org, owner.id, outsider.id)).toEqual({
      ok: false,
      error: "not_member",
    });
    expect(await transferOwnership(owner.client, org, owner.id, owner.id)).toEqual({
      ok: false,
      error: "forbidden",
    });
    expect((await roles(id)).get(owner.id)).toBe("owner");
  });

  it("reports partial when the caller cannot be demoted", async () => {
    const { owner, member, id } = await setup();
    const demotionBlocked = (table: "memberships") => {
      const query = owner.client.from(table);
      return {
        select: query.select.bind(query),
        update: (values: { role: "owner" | "admin" | "member" }) =>
          values.role === "admin"
            ? {
                eq: () => ({
                  eq: () => ({ select: () => Promise.resolve({ data: [], error: null }) }),
                }),
              }
            : query.update(values),
      };
    };
    const failing = new Proxy(owner.client, {
      get: (target, prop, receiver): unknown =>
        prop === "from" ? demotionBlocked : Reflect.get(target, prop, receiver),
    });

    const result = await transferOwnership(failing, { id, role: "owner" }, owner.id, member.id);
    expect(result).toEqual({ ok: false, error: "partial" });
    const after = await roles(id);
    expect(after.get(member.id)).toBe("owner");
    expect(after.get(owner.id)).toBe("owner");
  });
});
