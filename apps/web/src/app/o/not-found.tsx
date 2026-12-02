import type { Route } from "next";
import { cookies } from "next/headers";
import Link from "next/link";

import { IconTile } from "@/components/icon-tile";
import { PageShell } from "@/components/page-shell";
import { OnboardingCard } from "@/components/onboarding-card";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { LAST_ORG_COOKIE, listOrganizations } from "@/server/organizations";
import { requireUser } from "@/server/session";
import { getSupabase } from "@/server/supabase/client";

export default async function NoAccessPage() {
  const user = await requireUser();
  const lastOrg = (await cookies()).get(LAST_ORG_COOKIE)?.value;
  const organizations = await listOrganizations(await getSupabase(), user.id);
  const last = organizations.find((organization) => organization.slug === lastOrg);

  return (
    <PageShell>
      <OnboardingCard
        icon={
          <IconTile>
            <rect x="4" y="9" width="12" height="8" rx="2" />
            <path d="M7 9V6.5a3 3 0 016 0V9" />
          </IconTile>
        }
        title="Organization not found"
        description="The link may point to an organization you are not a member of, or one that does not exist. Ask an Owner or Admin to invite you."
      >
        <div className="flex flex-col gap-2">
          <Link href="/app" className={buttonVariants()}>
            Choose an organization
          </Link>
          {last ? (
            <Link
              href={`/o/${last.slug}` as Route}
              className={cn(buttonVariants({ variant: "outline" }), "min-w-0")}
            >
              <span className="truncate">Back to {last.name}</span>
            </Link>
          ) : null}
        </div>
      </OnboardingCard>
    </PageShell>
  );
}
