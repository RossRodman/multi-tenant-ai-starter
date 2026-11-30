import "server-only";

import type { Client, MembershipRole } from "@repo/db";
import { notFound, redirect } from "next/navigation";

import { isSlug } from "@/lib/slug";
import { DEFAULT_NEXT } from "@/server/auth";
import { aiConfig, getServerEnv } from "@/server/env";
import type { AiConfig } from "@/server/env";
import { currentOrganization } from "@/server/organizations";
import { currentUser } from "@/server/session";
import { getSupabase } from "@/server/supabase/client";

export interface OrganizationAccess {
  user: { id: string };
  organization: { id: string; slug: string; name: string; role: MembershipRole };
  client: Client;
}

type Allowed = { ok: true; config: AiConfig } & OrganizationAccess;
type NotConfigured = { ok: false; refusal: "not_configured" } & OrganizationAccess;
type NoAccess = { ok: false; refusal: "signed_out" } | { ok: false; refusal: "not_found" };

export type AssistantContext = Allowed | NotConfigured | NoAccess;

async function organizationAccess(slug: string) {
  const user = await currentUser();
  if (!user) return "signed_out";
  const organization = isSlug(slug) ? await currentOrganization(user.id, slug) : null;
  if (!organization) return "not_found";
  return { user, organization, client: await getSupabase() };
}

export async function assistantContext(slug: string): Promise<AssistantContext> {
  const access = await organizationAccess(slug);
  if (access === "signed_out") return { ok: false, refusal: "signed_out" };
  if (access === "not_found") return { ok: false, refusal: "not_found" };

  const config = aiConfig(getServerEnv());
  return config
    ? { ok: true, config, ...access }
    : { ok: false, refusal: "not_configured", ...access };
}

export async function assistantPageContext(slug: string): Promise<Allowed | NotConfigured> {
  const context = await assistantContext(slug);
  if (!context.ok && context.refusal === "signed_out") redirect(`/sign-in?next=${DEFAULT_NEXT}`);
  if (!context.ok && context.refusal === "not_found") notFound();
  return context;
}
