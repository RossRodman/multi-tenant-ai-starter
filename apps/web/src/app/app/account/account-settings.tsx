import type { Route } from "next";
import Link from "next/link";

import { Card } from "@/components/card";
import type { DeletionBlocker } from "@/server/account";

import { DeleteAccount, PasswordForm, PasswordLinkForm, ProfileForm } from "./forms";

const SECTION = "flex flex-col gap-4 p-6";

export function AccountSettings({
  user,
  blockers,
  hasOrganizations,
}: {
  user: { email: string; name: string | null };
  blockers: DeletionBlocker[];
  hasOrganizations: boolean;
}) {
  return (
    <div className="flex max-w-3xl flex-col gap-4">
      <Card aria-labelledby="profile-heading" className={SECTION}>
        <h2 id="profile-heading" className="text-base font-bold">
          Profile
        </h2>
        <ProfileForm name={user.name ?? ""} email={user.email} />
      </Card>

      <Card aria-labelledby="password-heading" className={SECTION}>
        <h2 id="password-heading" className="text-base font-bold">
          Password
        </h2>
        <PasswordForm />
        <hr className="border-input" />
        <PasswordLinkForm />
      </Card>

      <Card
        aria-labelledby="delete-heading"
        className="flex flex-col gap-4 border-destructive-border p-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex min-w-0 flex-1 basis-64 flex-col gap-1.5">
            <h2 id="delete-heading" className="text-base font-bold text-destructive">
              Delete account
            </h2>
            <p className="text-sm text-muted-foreground">
              {hasOrganizations
                ? "Removes your account and your memberships. Organizations you own must be transferred or deleted first."
                : "Removes your account permanently. You own no organizations, so nothing needs to be transferred first."}
            </p>
          </div>
          <DeleteAccount email={user.email} blocked={blockers.length > 0} />
        </div>
        {blockers.length > 0 ? (
          <ul className="flex flex-col gap-2">
            {blockers.map(({ organization, memberCount }) => (
              <li
                key={organization.slug}
                className="flex items-center justify-between gap-3 rounded-lg border border-input p-3 text-sm"
              >
                <span className="min-w-0 truncate font-medium">{organization.name}</span>
                <Link
                  href={`/o/${organization.slug}/settings` as Route}
                  className="shrink-0 text-link underline-offset-4 hover:underline"
                >
                  {memberCount === 1 ? "Delete organization" : "Transfer ownership"}
                </Link>
              </li>
            ))}
          </ul>
        ) : null}
      </Card>
    </div>
  );
}
