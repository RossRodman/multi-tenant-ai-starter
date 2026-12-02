import { notFound, redirect } from "next/navigation";

import { Card } from "@/components/card";
import { canManage } from "@/lib/roles";
import { listMembers } from "@/server/members";
import { currentOrganization } from "@/server/organizations";
import { getServerEnv } from "@/server/env";
import { requireUser } from "@/server/session";
import { getSupabase } from "@/server/supabase/client";

import { DeleteOrganization } from "./delete-organization";
import { ProfileForm } from "./profile-form";
import { SettingsTabs } from "./settings-tabs";
import { TransferDialog } from "./transfer-dialog";

const SECTION = "flex flex-col gap-4 p-6";

export default async function SettingsPage({ params }: { params: Promise<{ slug: string }> }) {
  const user = await requireUser();
  const { slug } = await params;
  const organization = await currentOrganization(user.id, slug);
  if (!organization) notFound();
  if (!canManage(organization.role)) redirect(`/o/${organization.slug}/settings/account`);

  const isOwner = organization.role === "owner";
  const members = isOwner ? await listMembers(await getSupabase(), organization.id) : [];
  const owners = members.filter(({ role }) => role === "owner");
  const label = (member: (typeof members)[number]) => member.name ?? member.email;
  const candidates = members
    .filter(({ role }) => role !== "owner")
    .map((member) => ({ userId: member.userId, label: label(member), role: member.role }));

  return (
    <div className="flex max-w-2xl flex-col gap-6">
      <h1 className="text-[1.625rem] leading-tight font-bold tracking-tight">Settings</h1>
      <SettingsTabs slug={organization.slug} role={organization.role} current="organization" />

      <Card aria-labelledby="profile-heading" className={SECTION}>
        <h2 id="profile-heading" className="text-base font-bold">
          Organization profile
        </h2>
        <ProfileForm
          slug={organization.slug}
          name={organization.name}
          host={new URL(getServerEnv().appUrl).host}
        />
      </Card>

      {isOwner ? (
        <>
          <Card aria-labelledby="ownership-heading" className={SECTION}>
            <h2 id="ownership-heading" className="text-base font-bold">
              Ownership
            </h2>
            <p className="text-sm text-muted-foreground">
              {owners.map(label).join(", ")}{" "}
              {owners.length === 1 ? "is the Owner" : "are the Owners"}.
            </p>
            <TransferDialog slug={organization.slug} candidates={candidates} />
          </Card>

          <Card
            aria-labelledby="delete-heading"
            className="flex flex-col gap-4 border-destructive-border p-6"
          >
            <h2 id="delete-heading" className="text-base font-bold text-destructive">
              Delete organization
            </h2>
            <p className="text-sm text-muted-foreground">
              Permanently deletes {organization.name}, its members and data. The subscription is
              cancelled immediately and unused time is not refunded. This cannot be undone.
            </p>
            <DeleteOrganization slug={organization.slug} name={organization.name} />
          </Card>
        </>
      ) : null}
    </div>
  );
}
