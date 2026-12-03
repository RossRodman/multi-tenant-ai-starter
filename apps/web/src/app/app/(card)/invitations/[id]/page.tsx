import { z } from "zod";

import { OrganizationAvatar } from "@/components/avatar";
import { OnboardingCard } from "@/components/onboarding-card";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { daysLeftLabel } from "@/lib/format";
import { roleLabel } from "@/lib/roles";
import { getMyInvitation } from "@/server/invitations";
import { requireUser } from "@/server/session";
import { getSupabase } from "@/server/supabase/client";

import {
  acceptInvitationAction,
  declineInvitationAction,
  switchAccountAction,
} from "../../../actions";
import {
  ACCEPT_ERROR_PARAM,
  ACCEPT_ERROR_SEAT_LIMIT,
  ACCEPT_ERROR_UNKNOWN,
  errorMessages,
} from "../../../form-state";

function SwitchAccountForm({ id }: { id: string | undefined }) {
  return (
    <form action={switchAccountAction} className="text-sm text-muted-foreground">
      <input type="hidden" name="id" value={id ?? ""} />
      Signed in with the wrong account?{" "}
      <Button type="submit" variant="link" className="inline h-auto">
        Use a different email
      </Button>
    </form>
  );
}

export default async function InvitationPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await requireUser();
  const id = z.uuid().safeParse((await params).id);
  const invitation = id.success ? await getMyInvitation(await getSupabase(), id.data) : null;

  if (!invitation) {
    return (
      <OnboardingCard
        title="Invitation not available"
        description={`This invitation is not available for ${user.email ?? "this account"}. It may have been accepted, expired, been revoked or been sent to another address.`}
      >
        <SwitchAccountForm id={id.success ? id.data : undefined} />
      </OnboardingCard>
    );
  }

  const error = (await searchParams)[ACCEPT_ERROR_PARAM];
  const { organization } = invitation;

  return (
    <OnboardingCard
      icon={<OrganizationAvatar name={organization.name} className="size-16 rounded-2xl text-xl" />}
      title={`Join ${organization.name}`}
      description={
        <>
          {invitation.invitedByEmail} invited you to {organization.name} as{" "}
          {roleLabel(invitation.role)}.
        </>
      }
    >
      <div className="flex flex-col gap-4">
        {error === ACCEPT_ERROR_UNKNOWN ? (
          <Alert variant="destructive">{errorMessages.unknown}</Alert>
        ) : null}
        {error === ACCEPT_ERROR_SEAT_LIMIT ? (
          <Alert variant="destructive">
            {organization.name} has reached its member limit. Ask an owner to upgrade.
          </Alert>
        ) : null}
        <dl className="flex flex-col gap-2 rounded-lg border border-input p-3 text-sm">
          <div className="flex justify-between gap-3">
            <dt className="text-muted-foreground">Role</dt>
            <dd className="font-medium">{roleLabel(invitation.role)}</dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="text-muted-foreground">Your email</dt>
            <dd className="min-w-0 truncate font-medium">{user.email}</dd>
          </div>
        </dl>
        <p className="text-sm text-muted-foreground">
          This invitation expires {daysLeftLabel(invitation.expiresAt)}.
        </p>
        <div className="flex flex-col gap-2">
          <form action={acceptInvitationAction}>
            <input type="hidden" name="id" value={invitation.id} />
            <Button type="submit">Accept invitation</Button>
          </form>
          <form action={declineInvitationAction}>
            <input type="hidden" name="id" value={invitation.id} />
            <Button type="submit" variant="outline">
              Decline
            </Button>
          </form>
        </div>
        <SwitchAccountForm id={invitation.id} />
      </div>
    </OnboardingCard>
  );
}
