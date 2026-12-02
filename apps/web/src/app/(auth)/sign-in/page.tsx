import { AuthCard, AuthCardHeader } from "@/components/auth-card";
import { TextLink } from "@/components/text-link";
import { HeaderSlot } from "@/components/page-shell";
import { Alert } from "@/components/ui/alert";
import { safeNext } from "@/server/auth";
import { getServerEnv } from "@/server/env";
import { redirectIfSignedIn } from "@/server/session";

import { GoogleForm } from "./google-form";
import { SignInForm } from "./sign-in-form";

export default async function SignInPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string; notice?: string }>;
}) {
  await redirectIfSignedIn();
  const params = await searchParams;
  const next = safeNext(params.next);
  const googleEnabled = getServerEnv().googleEnabled;

  return (
    <>
      <HeaderSlot>
        New here? <TextLink href="/sign-up">Create an account</TextLink>
      </HeaderSlot>
      <AuthCard>
        <AuthCardHeader
          title="Welcome back"
          description="Log in to continue to your organizations."
        />
        {params.error === "oauth" ? (
          <Alert variant="destructive">Google sign-in failed. Try again.</Alert>
        ) : null}
        {params.notice === "account-deleted" ? <Alert>Your account was deleted.</Alert> : null}
        {googleEnabled ? (
          <>
            <GoogleForm next={next} />
            <div className="flex items-center gap-3 text-sm text-muted-foreground">
              <span className="h-px flex-1 bg-input" />
              or use email
              <span className="h-px flex-1 bg-input" />
            </div>
          </>
        ) : null}
        <SignInForm next={next} />
      </AuthCard>
    </>
  );
}
