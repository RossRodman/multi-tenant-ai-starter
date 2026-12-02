import type { Route } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { OrganizationAvatar } from "@/components/avatar";
import { OnboardingCard } from "@/components/onboarding-card";
import { Button, buttonVariants } from "@/components/ui/button";
import { appDestination } from "@/lib/app-destination";
import { memberCountLabel } from "@/lib/format";
import { roleLabel } from "@/lib/roles";
import { cn } from "@/lib/utils";
import { listMyInvitations } from "@/server/invitations";
import { lastOpenedOrganization, listOrganizations } from "@/server/organizations";
import { requireUser } from "@/server/session";
import { getSupabase } from "@/server/supabase/client";

import { acceptInvitationAction, declineInvitationAction } from "../actions";

export default async function AppHomePage({
  searchParams,
}: {
  searchParams: Promise<{ invitation?: string | string[] }>;
}) {
  const user = await requireUser();
  const client = await getSupabase();
  const { invitation } = await searchParams;
  if (typeof invitation === "string")
    redirect(`/app/invitations/${encodeURIComponent(invitation)}` as Route);

  const [organizations, invitations, lastOrg] = await Promise.all([
    listOrganizations(client, user.id),
    user.email ? listMyInvitations(client, user.email) : [],
    lastOpenedOrganization(client),
  ]);

  const destination = appDestination({
    pendingInvitations: invitations.length,
    lastOrg,
    organizations,
  });
  if (destination.kind === "redirect") redirect(`/o/${destination.slug}` as Route);
  if (destination.kind === "create") redirect("/app/new");

  return (
    <OnboardingCard
      title="Choose an organization"
      description="Pick where you want to work. You can belong to several and switch any time."
    >
      <div className="flex flex-col gap-5">
        {invitations.length > 0 ? (
          <section className="flex flex-col gap-3" aria-labelledby="invitations-heading">
            <h2
              id="invitations-heading"
              className="text-xs font-semibold tracking-wide text-muted-foreground uppercase"
            >
              Invitations
            </h2>
            <ul className="flex flex-col gap-2">
              {invitations.map((item) => (
                <li
                  key={item.id}
                  className="flex flex-wrap items-center gap-3 rounded-lg border border-input bg-background p-3"
                >
                  <OrganizationAvatar name={item.organization.name} />
                  <div className="flex min-w-0 flex-1 basis-40 flex-col">
                    <span className="truncate font-medium">{item.organization.name}</span>
                    <span className="truncate text-sm text-muted-foreground">
                      Invited by {item.invitedByEmail} as {roleLabel(item.role)}
                    </span>
                  </div>
                  <div className="flex w-full gap-2 max-sm:[&>form]:flex-1 max-sm:[&_button]:w-full sm:w-auto">
                    <form action={declineInvitationAction}>
                      <input type="hidden" name="id" value={item.id} />
                      <Button
                        type="submit"
                        variant="outline"
                        className="w-auto px-3 whitespace-nowrap"
                      >
                        Decline
                      </Button>
                    </form>
                    <form action={acceptInvitationAction}>
                      <input type="hidden" name="id" value={item.id} />
                      <Button type="submit" className="w-auto px-3 whitespace-nowrap">
                        Accept and join
                      </Button>
                    </form>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        {organizations.length > 0 ? (
          <section className="flex flex-col gap-3" aria-labelledby="organizations-heading">
            <h2
              id="organizations-heading"
              className="text-xs font-semibold tracking-wide text-muted-foreground uppercase"
            >
              Your organizations
            </h2>
            <ul className="flex flex-col gap-2">
              {organizations.map((organization) => (
                <li
                  key={organization.id}
                  className="flex items-center gap-3 rounded-lg border border-input bg-background p-3"
                >
                  <OrganizationAvatar name={organization.name} />
                  <div className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate font-medium">{organization.name}</span>
                    <span className="truncate text-sm text-muted-foreground">
                      {organization.slug}
                    </span>
                    <span className="text-sm text-muted-foreground">
                      You are {roleLabel(organization.role)} ·{" "}
                      {memberCountLabel(organization.memberCount)}
                    </span>
                  </div>
                  <Link
                    href={`/o/${organization.slug}` as Route}
                    className={cn(buttonVariants({ variant: "outline" }), "w-auto px-3")}
                  >
                    Open
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        <Link
          href="/app/new"
          className="flex h-10 items-center justify-center rounded-lg border border-dashed border-input text-sm text-muted-foreground hover:bg-hover hover:text-foreground"
        >
          + Create a new organization
        </Link>
      </div>
    </OnboardingCard>
  );
}
