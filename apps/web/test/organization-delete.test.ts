import pg from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { stubBillingEnv } from "./billing-helpers";
import { env } from "./env";
import { createAdminClient, createUser } from "./harness";

stubBillingEnv();

const subscriptions = new Map<string, { id: string; status: string }[]>();
const cancel = vi.fn((_id: string, _options: object) => Promise.resolve({}));
const expire = vi.fn((_id: string) => Promise.resolve({}));
const listSessions = vi.fn((_params: object) => [] as { id: string }[]);
let configured = true;

vi.mock("@/server/billing/stripe", () => ({
  getStripe: () => ({
    subscriptions: {
      list: ({ customer }: { customer: string }) => subscriptions.get(customer) ?? [],
      cancel,
    },
    checkout: { sessions: { list: listSessions, expire } },
  }),
  isBillingConfigured: () => configured,
}));

const { deleteOrganization } = await import("../src/server/organizations/delete");
const { createOrganization } = await import("../src/server/organizations");

const db = new pg.Client({ connectionString: env.dbUrl });
const users: { id: string }[] = [];
const orgIds: string[] = [];

async function setup(role: "owner" | "admin" | "member" = "owner", withCustomer = true) {
  const owner = await createUser("orgdel-owner");
  const actor = role === "owner" ? owner : await createUser(`orgdel-${role}`);
  users.push(owner, actor);
  const slug = `orgdel-${crypto.randomUUID().slice(0, 8)}`;
  await createOrganization(owner.client, { name: "Doomed", slug });
  const { rows } = await db.query<{ id: string }>(
    "select id from public.organizations where slug = $1",
    [slug],
  );
  const id = rows[0]?.id ?? "";
  orgIds.push(id);
  if (role !== "owner") {
    await db.query("insert into public.memberships values ($1, $2, $3)", [id, actor.id, role]);
  }
  const customerId = `cus_${crypto.randomUUID().replaceAll("-", "")}`;
  if (withCustomer) {
    await db.query(
      "insert into private.billing_customers (organization_id, stripe_customer_id) values ($1, $2)",
      [id, customerId],
    );
    subscriptions.set(customerId, [{ id: `sub_${id}`, status: "active" }]);
  }
  return { actor, organization: { id, slug, role }, customerId };
}

const exists = async (id: string) =>
  (await db.query("select 1 from public.organizations where id = $1", [id])).rowCount === 1;

beforeAll(async () => {
  await db.connect();
});

beforeEach(() => {
  configured = true;
  cancel.mockClear();
  expire.mockClear();
  listSessions.mockClear();
});

afterAll(async () => {
  await db.query("delete from public.organizations where id = any ($1)", [orgIds]);
  for (const { id } of users) await createAdminClient().auth.admin.deleteUser(id);
  await db.end();
});

describe("deleteOrganization", () => {
  it.each(["admin", "member"] as const)("refuses a %s without touching Stripe", async (role) => {
    const { actor, organization } = await setup(role);
    const result = await deleteOrganization(actor.client, organization, organization.slug);
    expect(result).toEqual({ ok: false, error: "forbidden" });
    expect(cancel).not.toHaveBeenCalled();
    expect(listSessions).not.toHaveBeenCalled();
    expect(await exists(organization.id)).toBe(true);
  });

  it("does nothing on a wrong confirmation", async () => {
    const { actor, organization } = await setup();
    const result = await deleteOrganization(actor.client, organization, "something-else");
    expect(result).toEqual({ ok: false, error: "forbidden" });
    expect(cancel).not.toHaveBeenCalled();
    expect(await exists(organization.id)).toBe(true);
  });

  it("keeps the organization when Stripe fails", async () => {
    const { actor, organization } = await setup();
    cancel.mockRejectedValueOnce(new Error("stripe down"));
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const result = await deleteOrganization(actor.client, organization, organization.slug);
    expect(result).toEqual({ ok: false, error: "billing_failed" });
    expect(await exists(organization.id)).toBe(true);
  });

  it("keeps the organization when Stripe is not configured but a customer exists", async () => {
    const { actor, organization } = await setup();
    configured = false;
    const result = await deleteOrganization(actor.client, organization, organization.slug);
    expect(result).toEqual({ ok: false, error: "billing_unavailable" });
    expect(await exists(organization.id)).toBe(true);
  });

  it("makes no Stripe call without a customer", async () => {
    const { actor, organization } = await setup("owner", false);
    expect(await deleteOrganization(actor.client, organization, organization.slug)).toEqual({
      ok: true,
    });
    expect(cancel).not.toHaveBeenCalled();
    expect(listSessions).not.toHaveBeenCalled();
    expect(await exists(organization.id)).toBe(false);
  });

  it("cancels before the delete, sweeps after, and deletes the organization", async () => {
    const { actor, organization, customerId } = await setup();
    const result = await deleteOrganization(actor.client, organization, organization.slug);
    expect(result).toEqual({ ok: true });
    expect(await exists(organization.id)).toBe(false);
    expect(cancel).toHaveBeenCalledWith(`sub_${organization.id}`, {
      invoice_now: false,
      prorate: false,
    });
    expect(listSessions).toHaveBeenCalledTimes(2);
    expect(listSessions).toHaveBeenCalledWith(expect.objectContaining({ customer: customerId }));
  });

  it("only logs when the sweep after the delete fails", async () => {
    const { actor, organization } = await setup();
    cancel.mockResolvedValueOnce({}).mockRejectedValueOnce(new Error("stripe down"));
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const result = await deleteOrganization(actor.client, organization, organization.slug);
    expect(result).toEqual({ ok: true });
    expect(log).toHaveBeenCalled();
    expect(await exists(organization.id)).toBe(false);
  });
});
