import "server-only";

import type { Client } from "@repo/db";

import { PASSWORD_MIN_LENGTH } from "@/lib/password";

import { fail } from "../auth/errors";
import type { AuthError } from "../auth/errors";
import { passwordChangeLimiter } from "../rate-limit";

export type ChangePasswordError =
  "invalid_current" | "rate_limited" | "weak_password" | "same_password" | "unknown";

function toChangeError(error: AuthError): ChangePasswordError {
  return error === "weak_password" || error === "same_password" || error === "rate_limited"
    ? error
    : "unknown";
}

export async function changePassword(
  client: Client,
  sessionless: Client,
  {
    userId,
    email,
    current,
    next,
  }: { userId: string; email: string; current: string; next: string },
): Promise<{ ok: true } | { ok: false; error: ChangePasswordError }> {
  if (!passwordChangeLimiter.hit(userId).ok) return { ok: false, error: "rate_limited" };
  if (next.length < PASSWORD_MIN_LENGTH) return { ok: false, error: "weak_password" };

  const signedIn = await sessionless.auth.signInWithPassword({ email, password: current });
  if (signedIn.error) {
    return {
      ok: false,
      error:
        signedIn.error.code === "invalid_credentials"
          ? "invalid_current"
          : toChangeError(fail(signedIn.error).error),
    };
  }

  try {
    const { error } = await sessionless.auth.updateUser({ password: next });
    if (!error) {
      await client.auth.signInWithPassword({ email, password: next });
      return { ok: true };
    }
    return { ok: false, error: toChangeError(fail(error).error) };
  } finally {
    await sessionless.auth.signOut({ scope: "local" });
  }
}
