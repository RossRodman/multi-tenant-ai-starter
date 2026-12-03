import { redirect } from "next/navigation";

import { AuthCard, AuthCardHeader } from "@/components/auth-card";
import { DEFAULT_NEXT, isRecoverySession } from "@/server/auth";
import { currentUser } from "@/server/session";
import { getRecoveryMarker } from "@/server/supabase/recovery";

import { ResetPasswordForm } from "./reset-password-form";

export default async function ResetPasswordPage() {
  const user = await currentUser();
  if (!user) redirect("/sign-in");
  if (!isRecoverySession(user, await getRecoveryMarker())) redirect(DEFAULT_NEXT);

  return (
    <AuthCard>
      <AuthCardHeader
        icon
        title="Set a new password"
        description="Choose a password you have not used before."
      />
      <ResetPasswordForm />
    </AuthCard>
  );
}
