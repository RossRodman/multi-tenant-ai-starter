"use client";

import type { MembershipRole } from "@repo/db";
import Link from "next/link";
import type { Route } from "next";
import { useActionState, useState } from "react";

import { inviteMembersAction } from "@/app/o/[slug]/actions";
import { inviteErrorMessages, inviteInitialState, rowsKey } from "@/app/o/[slug]/form-state";
import { InviteResults } from "@/app/o/[slug]/invite-results";
import { InviteRows } from "@/app/o/[slug]/invite-rows";
import { SeatHint, formSeatDemand, noSeatDemand, seatsBlocked } from "@/app/o/[slug]/seat-hint";
import type { KnownEmails } from "@/app/o/[slug]/seat-hint";
import { SubmitButton } from "@/app/(auth)/auth-ui";
import { Alert } from "@/components/ui/alert";
import type { SeatUsage } from "@/lib/billing";
import { buttonVariants } from "@/components/ui/button";
import { OnboardingCard } from "@/components/onboarding-card";
import { HeaderSlot } from "@/components/page-shell";
import { Stepper } from "@/components/stepper";

export function TeamStep({
  slug,
  viewerRole,
  seats,
  known,
}: {
  slug: string;
  viewerRole: MembershipRole;
  seats: SeatUsage;
  known: KnownEmails;
}) {
  const [state, action] = useActionState(inviteMembersAction, inviteInitialState);
  const [demand, setDemand] = useState(noSeatDemand);
  const blocked = seatsBlocked(seats, demand);
  const organizationHref = `/o/${slug}` as Route;

  if (state.results) {
    return (
      <>
        <HeaderSlot>
          <Stepper current="Done" />
        </HeaderSlot>
        <OnboardingCard title="You're all set">
          <InviteResults results={state.results} />
          <Link href={organizationHref} className={buttonVariants()}>
            Open organization
          </Link>
        </OnboardingCard>
      </>
    );
  }

  return (
    <>
      <HeaderSlot>
        <Stepper current="Team" />
      </HeaderSlot>
      <OnboardingCard
        title="Invite your team"
        description="Add teammates now or skip this step and do it later."
      >
        <form
          action={action}
          onChange={(event) => {
            setDemand(formSeatDemand(event.currentTarget, known));
          }}
          className="flex flex-col gap-5"
        >
          <input type="hidden" name="slug" value={slug} />
          <InviteRows
            key={rowsKey(state.rows)}
            viewerRole={viewerRole}
            defaults={state.error ? state.rows : undefined}
          />
          <SeatHint seats={seats} demand={demand} slug={slug} isOwner={viewerRole === "owner"} />
          {state.error ? (
            <Alert variant="destructive">{inviteErrorMessages[state.error]}</Alert>
          ) : null}
          <SubmitButton pendingLabel="Sending..." {...(blocked ? { disabled: true } : {})}>
            Send invitations
          </SubmitButton>
          <Link href={organizationHref} className={buttonVariants({ variant: "outline" })}>
            Skip for now
          </Link>
        </form>
      </OnboardingCard>
    </>
  );
}
