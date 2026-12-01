import { AuthCard, AuthCardHeader } from "@/components/auth-card";
import { TextLink } from "@/components/text-link";
import { redirectIfSignedIn } from "@/server/session";

import { ForgotPasswordForm } from "./forgot-password-form";

export default async function ForgotPasswordPage() {
  await redirectIfSignedIn();

  return (
    <AuthCard>
      <AuthCardHeader
        icon
        title="Reset your password"
        description="Enter your email and we will send you a link to choose a new password."
      />
      <ForgotPasswordForm />
      <p className="text-center text-sm">
        <TextLink href="/sign-in">Back to log in</TextLink>
      </p>
    </AuthCard>
  );
}
