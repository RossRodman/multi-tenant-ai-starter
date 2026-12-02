"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { NAME_MESSAGE } from "@/app/(auth)/form-state";
import type { ConfirmState } from "@/components/typed-confirm-dialog";
import { text } from "@/lib/form";
import { PASSWORD_LENGTH_MESSAGE } from "@/lib/password";
import { changePassword, deleteAccount, updateName } from "@/server/account";
import { requestPasswordReset } from "@/server/auth";
import { getServerEnv } from "@/server/env";
import { forgetOrganization } from "@/server/organizations";
import { authLimiter, clientIp } from "@/server/rate-limit";
import { requireUser } from "@/server/session";
import { getSessionlessSupabase, getSupabase } from "@/server/supabase/client";

import type { AccountFormState } from "./form-state";

const GENERIC_ERROR = "Something went wrong. Try again.";
const RATE_LIMITED = "Too many attempts. Try again in a few minutes.";

export async function saveProfileAction(
  _prev: AccountFormState,
  formData: FormData,
): Promise<AccountFormState> {
  await requireUser();
  const name = text(formData, "name");

  const result = await updateName(await getSupabase(), name);
  if (!result.ok) {
    return result.error === "invalid_name"
      ? { fieldErrors: { name: NAME_MESSAGE }, name }
      : { error: GENERIC_ERROR, name };
  }
  revalidatePath("/", "layout");
  return { saved: true, name: result.name };
}

export async function changePasswordAction(
  _prev: AccountFormState,
  formData: FormData,
): Promise<AccountFormState> {
  const user = await requireUser();
  if (!user.email) return { error: GENERIC_ERROR };

  const current = text(formData, "current");
  const next = text(formData, "next");
  if (!current) return { fieldErrors: { current: "Enter your current password." } };

  const result = await changePassword(await getSupabase(), getSessionlessSupabase(), {
    userId: user.id,
    email: user.email,
    current,
    next,
  });
  if (result.ok) return { saved: true };

  switch (result.error) {
    case "invalid_current":
      return { fieldErrors: { current: "Current password is incorrect." } };
    case "weak_password":
      return { fieldErrors: { next: PASSWORD_LENGTH_MESSAGE } };
    case "same_password":
      return { fieldErrors: { next: "Choose a password you have not used before." } };
    case "rate_limited":
      return { error: RATE_LIMITED };
    case "unknown":
      return { error: GENERIC_ERROR };
  }
}

export async function sendPasswordLinkAction(
  _prev: AccountFormState,
  _formData: FormData,
): Promise<AccountFormState> {
  const user = await requireUser();
  if (!user.email) return { error: GENERIC_ERROR };

  const ip = clientIp(await headers(), getServerEnv().trustedProxyHops);
  if (!authLimiter.allow(ip, user.email)) return { error: RATE_LIMITED };

  const result = await requestPasswordReset(getSessionlessSupabase(), user.email);
  return result.ok ? { saved: true } : { error: GENERIC_ERROR };
}

const deleteMessages = {
  confirmation: "Type your email address exactly.",
  rate_limited: RATE_LIMITED,
  owns_organizations:
    "You are the only owner of an organization. Transfer ownership or delete it first.",
  unknown: GENERIC_ERROR,
} as const;

export async function deleteAccountAction(
  _prev: ConfirmState,
  formData: FormData,
): Promise<ConfirmState> {
  const user = await requireUser();
  if (!user.email) return { error: GENERIC_ERROR };

  const result = await deleteAccount(
    await getSupabase(),
    { email: user.email },
    text(formData, "confirmation"),
  );
  if (!result.ok) return { error: deleteMessages[result.error] };

  await forgetOrganization();
  redirect("/sign-in?notice=account-deleted");
}
