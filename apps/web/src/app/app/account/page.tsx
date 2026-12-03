import Link from "next/link";
import { redirect } from "next/navigation";

import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { accountDeletionBlockers } from "@/server/account";
import { listOrganizations } from "@/server/organizations";
import { requireUser } from "@/server/session";
import { getSupabase } from "@/server/supabase/client";

import { AccountSettings } from "./account-settings";

export default async function AccountPage() {
  const user = await requireUser();
  if (!user.email) redirect("/app");
  const client = await getSupabase();
  const [blockers, organizations] = await Promise.all([
    accountDeletionBlockers(client, user.id),
    listOrganizations(client, user.id),
  ]);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1.5">
        <h1 className="text-[1.75rem] leading-tight font-bold">Account settings</h1>
        <p className="text-[15px] text-muted-foreground">
          Your profile and sign-in. These stay available when you are not in an organization.
        </p>
      </div>
      {organizations.length === 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-[14px] border border-accent-foreground/15 bg-accent px-4 py-3 text-sm text-accent-foreground">
          <p className="min-w-0 flex-1 basis-60">
            <strong>You are not in an organization.</strong> Join or create one to use tickets, the
            assistant and billing.
          </p>
          <Link
            href="/app"
            className={cn(
              buttonVariants(),
              "h-11 w-auto rounded-[10px] px-4 text-[15px] font-semibold",
            )}
          >
            Choose organization
          </Link>
        </div>
      ) : null}
      <AccountSettings
        user={{ email: user.email, name: user.name }}
        blockers={blockers}
        hasOrganizations={organizations.length > 0}
      />
    </div>
  );
}
