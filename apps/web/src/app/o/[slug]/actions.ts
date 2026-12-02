"use server";

import type { Route } from "next";
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";

import type { ConfirmState } from "@/components/typed-confirm-dialog";
import { text } from "@/lib/form";
import { INVITE_ROWS_MAX } from "@/lib/invitations";
import type { InviteRow } from "@/lib/invitations";
import { ROLES, canManage } from "@/lib/roles";
import { isSlug } from "@/lib/slug";
import { inviteMembers, resendInvitation, revokeInvitation } from "@/server/invitations";
import type { InviteResult } from "@/server/invitations";
import { changeRole, removeMember, transferOwnership } from "@/server/members";
import {
  LAST_ORG_COOKIE,
  deleteOrganization,
  forgetOrganization,
  getOrganization,
  rememberOrganization,
  updateOrganization,
} from "@/server/organizations";
import type { UpdateOrganizationError } from "@/server/organizations";
import { inviteLimiter } from "@/server/rate-limit";
import { requireUser } from "@/server/session";
import { getSupabase } from "@/server/supabase/client";

import type { InviteFormState, MemberStatus, ProfileFormState } from "./form-state";
import { settingsFieldMessages } from "./form-state";

const roleSchema = z.enum(ROLES);
const uuidSchema = z.uuid();
const slugSchema = z.string().refine(isSlug);

function slugOf(formData: FormData) {
  const slug = slugSchema.safeParse(text(formData, "slug"));
  if (!slug.success) redirect("/app");
  return slug.data;
}

async function context(formData: FormData) {
  const user = await requireUser();
  const client = await getSupabase();
  const organization = await getOrganization(client, user.id, slugOf(formData));
  return { user, client, organization };
}

const RESEND_STATUS: Partial<Record<InviteResult, MemberStatus>> = {
  sent: "resent",
  not_sent: "not_sent",
  already_member: "already_member",
  seat_limit: "seat_limit",
  forbidden: "forbidden",
};

const membersPath = (slug: string) => `/o/${slug}/members` as Route;

function backToMembers(slug: string, status?: MemberStatus, tab?: "invitations"): never {
  revalidatePath(membersPath(slug));
  const query = new URLSearchParams();
  if (tab) query.set("tab", tab);
  if (status) query.set("status", status);
  const suffix = query.size > 0 ? `?${query.toString()}` : "";
  redirect(`${membersPath(slug)}${suffix}` as Route);
}

export async function inviteMembersAction(
  prev: InviteFormState,
  formData: FormData,
): Promise<InviteFormState> {
  const user = await requireUser();

  const emails = formData.getAll("email");
  const roles = formData.getAll("role");
  const rows: InviteRow[] = [];
  for (const [index, value] of emails.entries()) {
    const email = typeof value === "string" ? value.trim() : "";
    if (email === "") continue;
    const role = roleSchema.safeParse(roles[index]);
    if (!role.success) return { error: "unknown" };
    rows.push({ email, role: role.data });
  }

  if (rows.length === 0) return { error: "empty", rows };
  if (rows.length > INVITE_ROWS_MAX) return { error: "too_many", rows };
  if (!inviteLimiter.take(user.id, rows.length).ok) return { error: "rate_limited", rows };

  const client = await getSupabase();
  const organization = await getOrganization(client, user.id, slugOf(formData));
  if (!organization || !canManage(organization.role) || !user.email) {
    return { error: "forbidden", rows };
  }

  const results = await inviteMembers(client, organization, { email: user.email }, rows);
  revalidatePath(membersPath(organization.slug));
  return { results, submission: (prev.submission ?? 0) + 1 };
}

export async function revokeInvitationAction(formData: FormData): Promise<void> {
  const { client, organization } = await context(formData);
  const id = uuidSchema.safeParse(text(formData, "id"));
  if (!organization || !id.success) {
    return backToMembers(slugOf(formData), "forbidden", "invitations");
  }

  const result = await revokeInvitation(client, organization.id, id.data);
  backToMembers(organization.slug, result.ok ? "revoked" : result.error, "invitations");
}

export async function resendInvitationAction(formData: FormData): Promise<void> {
  const slug = slugOf(formData);
  const user = await requireUser();
  if (!inviteLimiter.take(user.id, 1).ok) {
    return backToMembers(slug, "rate_limited", "invitations");
  }

  const client = await getSupabase();
  const organization = await getOrganization(client, user.id, slug);
  const id = uuidSchema.safeParse(text(formData, "id"));
  if (!organization || !id.success || !user.email) {
    return backToMembers(slug, "forbidden", "invitations");
  }

  const result = await resendInvitation(client, organization, { email: user.email }, id.data);
  const status: MemberStatus = RESEND_STATUS[result] ?? "unknown";
  backToMembers(organization.slug, status, "invitations");
}

export async function changeRoleAction(formData: FormData): Promise<void> {
  const { client, organization } = await context(formData);
  const userId = uuidSchema.safeParse(text(formData, "user_id"));
  const role = roleSchema.safeParse(text(formData, "role"));
  if (!organization || !userId.success || !role.success) {
    return backToMembers(slugOf(formData), "forbidden");
  }

  const result = await changeRole(client, organization.id, userId.data, role.data);
  backToMembers(organization.slug, result.ok ? undefined : result.error);
}

export async function removeMemberAction(formData: FormData): Promise<void> {
  const { client, organization } = await context(formData);
  const userId = uuidSchema.safeParse(text(formData, "user_id"));
  if (!organization || !userId.success) return backToMembers(slugOf(formData), "forbidden");

  const result = await removeMember(client, organization.id, userId.data);
  backToMembers(organization.slug, result.ok ? undefined : result.error);
}

export async function leaveOrganizationAction(formData: FormData): Promise<void> {
  const { user, client, organization } = await context(formData);
  if (!organization) redirect("/app");

  const result = await removeMember(client, organization.id, user.id);
  if (!result.ok) return backToMembers(organization.slug, result.error);
  revalidatePath("/app");
  redirect("/app");
}

export async function updateOrganizationProfileAction(
  _prev: ProfileFormState,
  formData: FormData,
): Promise<ProfileFormState> {
  const { client, organization } = await context(formData);
  const values = { name: text(formData, "name"), slug: text(formData, "new_slug") };
  if (!organization || !canManage(organization.role)) return { error: "forbidden", values };

  if (values.name !== organization.name) {
    const renamed = await updateOrganization(client, organization.id, { name: values.name });
    if (!renamed.ok) return profileFailure(renamed.error, "name", values);
  }

  if (values.slug !== organization.slug) {
    const moved = await updateOrganization(client, organization.id, { slug: values.slug });
    if (!moved.ok) return profileFailure(moved.error, "slug", values);
    revalidatePath(`/o/${organization.slug}`, "layout");
    await rememberOrganization(moved.slug);
    redirect(`/o/${moved.slug}/settings` as Route);
  }

  revalidatePath(`/o/${organization.slug}`, "layout");
  return { saved: true, values };
}

function profileFailure(
  error: UpdateOrganizationError,
  field: "name" | "slug",
  values: { name: string; slug: string },
): ProfileFormState {
  switch (error) {
    case "invalid_name":
    case "invalid_slug":
    case "slug_taken":
      return { fieldErrors: { [field]: settingsFieldMessages[error] }, values };
    case "forbidden":
    case "unknown":
      return { error, values };
  }
}

const transferMessages = {
  forbidden: "You are not allowed to transfer ownership.",
  not_member: "Choose a member who is not an owner.",
  partial:
    "The new owner is set, but your role could not be changed. You are still an owner too. Try again from the members page.",
  unknown: "Something went wrong. Try again.",
} as const;

export async function transferOwnershipAction(
  _prev: ConfirmState,
  formData: FormData,
): Promise<ConfirmState> {
  const { user, client, organization } = await context(formData);
  const target = z.uuid().safeParse(text(formData, "user_id"));
  if (!organization || !target.success) return { error: transferMessages.forbidden };

  const result = await transferOwnership(client, organization, user.id, target.data);
  revalidatePath(`/o/${organization.slug}`, "layout");
  if (!result.ok) return { error: transferMessages[result.error] };
  redirect(`/o/${organization.slug}/settings` as Route);
}

const deleteMessages = {
  forbidden: "Type the slug exactly. Only owners can delete an organization.",
  billing_unavailable:
    "Billing is not configured, so the subscription could not be cancelled. Nothing was deleted.",
  billing_failed:
    "The subscription could not be cancelled, so nothing was deleted. Try again in a moment.",
  unknown: "Something went wrong. Try again.",
} as const;

export async function deleteOrganizationAction(
  _prev: ConfirmState,
  formData: FormData,
): Promise<ConfirmState> {
  const { client, organization } = await context(formData);
  if (!organization) return { error: deleteMessages.forbidden };

  const result = await deleteOrganization(client, organization, text(formData, "confirmation"));
  if (!result.ok) return { error: deleteMessages[result.error] };

  revalidatePath("/app");
  if ((await cookies()).get(LAST_ORG_COOKIE)?.value === organization.slug) {
    await forgetOrganization();
  }
  redirect("/app");
}
