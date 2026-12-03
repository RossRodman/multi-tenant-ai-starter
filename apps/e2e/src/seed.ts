import { createServiceClient, createSessionlessClient } from "@repo/db";
import type { Client } from "@repo/db";
import pg from "pg";

import { env } from "./env";

export const PASSWORD = "correct-horse-battery";

export interface SeededUser {
  id: string;
  email: string;
  name: string;
  client: Client;
}

export interface SeededOrganization {
  id: string;
  slug: string;
  name: string;
}

export const unique = (label: string) => `${label}-${crypto.randomUUID().slice(0, 8)}`;

export class Seed {
  private readonly admin = createServiceClient({ url: env.supabaseUrl, secretKey: env.secretKey });
  private db: pg.Client | undefined;
  private readonly userIds: string[] = [];
  private readonly organizationIds: string[] = [];

  private async query<T extends pg.QueryResultRow>(text: string, values: unknown[]) {
    if (!this.db) {
      this.db = new pg.Client({ connectionString: env.dbUrl });
      await this.db.connect();
    }
    return this.db.query<T>(text, values);
  }

  async user(label: string, name = "Test User", fixedEmail?: string): Promise<SeededUser> {
    const email = fixedEmail ?? `${unique(label)}@example.com`;
    if (fixedEmail) await this.purgeUser(fixedEmail);
    const created = await this.admin.auth.admin.createUser({
      email,
      password: PASSWORD,
      email_confirm: true,
      user_metadata: { name },
    });
    if (created.error) throw created.error;
    this.userIds.push(created.data.user.id);

    const client = createSessionlessClient({
      url: env.supabaseUrl,
      key: env.publishableKey,
    });
    const signedIn = await client.auth.signInWithPassword({ email, password: PASSWORD });
    if (signedIn.error) throw signedIn.error;
    return { id: created.data.user.id, email, name, client };
  }

  private async findUserId(email: string) {
    const { data, error } = await this.admin.auth.admin.listUsers({ perPage: 1000 });
    if (error) throw error;
    return data.users.find((user) => user.email === email)?.id;
  }

  private async purgeUser(email: string) {
    const id = await this.findUserId(email);
    if (id) await this.deleteUser(id);
  }

  private async deleteUser(id: string) {
    await this.query(
      "delete from public.organizations where id in (select organization_id from public.memberships where user_id = $1 and role = 'owner')",
      [id],
    );
    const { error } = await this.admin.auth.admin.deleteUser(id);
    if (error) throw error;
  }

  async trackUser(email: string) {
    const id = await this.findUserId(email);
    if (id) this.userIds.push(id);
  }

  trackOrganization(slug: string) {
    return this.query<{ id: string }>("select id from public.organizations where slug = $1", [
      slug,
    ]).then(({ rows }) => {
      if (rows[0]) this.organizationIds.push(rows[0].id);
    });
  }

  async organization(
    owner: SeededUser,
    name: string,
    fixedSlug?: string,
  ): Promise<SeededOrganization> {
    const slug = fixedSlug ?? unique("org");
    if (fixedSlug) await this.query("delete from public.organizations where slug = $1", [slug]);
    const { error } = await owner.client.from("organizations").insert({ name, slug });
    if (error) throw error;
    const { rows } = await this.query<{ id: string }>(
      "select id from public.organizations where slug = $1",
      [slug],
    );
    const id = rows[0]?.id;
    if (!id) throw new Error("organization not created");
    this.organizationIds.push(id);
    return { id, slug, name };
  }

  async ticket(author: SeededUser, organizationId: string, title: string, body = "") {
    const { error } = await author.client
      .from("tickets")
      .insert({ organization_id: organizationId, title, body });
    if (error) throw error;
  }

  async subscribe(organizationId: string, plan: "pro" | "team") {
    await this.query(
      "insert into public.subscriptions (id, organization_id, plan, interval, status) values ($1, $2, $3, 'month', 'active')",
      [`sub_e2e_${organizationId}`, organizationId, plan],
    );
  }

  async invite(
    owner: SeededUser,
    organization: SeededOrganization,
    email: string,
    role: "admin" | "member",
  ) {
    const invited = await owner.client
      .from("invitations")
      .insert({ organization_id: organization.id, email, role })
      .select("id")
      .single();
    if (invited.error) throw invited.error;
    return invited.data.id;
  }

  async join(
    owner: SeededUser,
    organization: SeededOrganization,
    member: SeededUser,
    role: "admin" | "member",
  ) {
    const id = await this.invite(owner, organization, member.email, role);
    const accepted = await member.client.rpc("accept_invitation", { invitation_id: id });
    if (accepted.error) throw accepted.error;
  }

  async dispose() {
    if (this.organizationIds.length > 0) {
      await this.query("delete from public.organizations where id = any ($1)", [
        this.organizationIds,
      ]);
    }
    try {
      for (const id of this.userIds) await this.deleteUser(id);
    } finally {
      this.organizationIds.length = 0;
      this.userIds.length = 0;
      await this.db?.end();
      this.db = undefined;
    }
  }
}
