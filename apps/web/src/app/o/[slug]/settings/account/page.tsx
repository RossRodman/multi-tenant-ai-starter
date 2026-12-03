import { notFound } from "next/navigation";

import { AccountSettings } from "@/app/app/account/account-settings";
import { accountDeletionBlockers } from "@/server/account";
import { currentOrganization } from "@/server/organizations";
import { requireUser } from "@/server/session";
import { getSupabase } from "@/server/supabase/client";

import { SettingsTabs } from "../settings-tabs";

export default async function AccountSettingsPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const user = await requireUser();
  const organization = await currentOrganization(user.id, (await params).slug);
  if (!organization || !user.email) notFound();
  const blockers = await accountDeletionBlockers(await getSupabase(), user.id);

  return (
    <div className="flex max-w-2xl flex-col gap-6">
      <h1 className="text-[1.625rem] leading-tight font-bold tracking-tight">Settings</h1>
      <SettingsTabs slug={organization.slug} role={organization.role} current="account" />
      <AccountSettings
        user={{ email: user.email, name: user.name }}
        blockers={blockers}
        hasOrganizations
      />
    </div>
  );
}
