import { AuthCard, AuthCardHeader } from "@/components/auth-card";
import { TextLink } from "@/components/text-link";
import { HeaderSlot } from "@/components/page-shell";
import { redirectIfSignedIn } from "@/server/session";

import { SignUpForm } from "./sign-up-form";

export default async function SignUpPage() {
  await redirectIfSignedIn();

  return (
    <>
      <HeaderSlot>
        Already have an account? <TextLink href="/sign-in">Log in</TextLink>
      </HeaderSlot>
      <AuthCard>
        <AuthCardHeader
          title="Create your account"
          description="Takes about two minutes. You will set up your organization next."
        />
        <SignUpForm />
      </AuthCard>
    </>
  );
}
