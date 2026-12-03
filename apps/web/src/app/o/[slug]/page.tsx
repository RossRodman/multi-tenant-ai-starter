import { PLANS } from "@repo/billing/plans";
import type { Route } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";

import { UserAvatar } from "@/components/avatar";
import { Card as Surface } from "@/components/card";
import { CheckIcon } from "@/components/icons/check-icon";
import { RolePill } from "@/components/role-pill";
import { Alert } from "@/components/ui/alert";
import { buttonVariants } from "@/components/ui/button";
import { formatDate, memberCountLabel } from "@/lib/format";
import { canManage, roleLabel } from "@/lib/roles";
import { cn } from "@/lib/utils";
import { getBilling } from "@/server/billing";
import { listMembers } from "@/server/members";
import { currentOrganization } from "@/server/organizations";
import { requireUser } from "@/server/session";
import { getSupabase } from "@/server/supabase/client";

const CARD_TITLE = "text-xs font-semibold tracking-wide text-muted-foreground uppercase";
const ACTION = "h-10 w-auto rounded-[10px] px-4 text-sm font-semibold";
const RECENT_MEMBERS = 5;

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Surface aria-label={title} className="flex flex-col gap-3 p-5">
      <h2 className={CARD_TITLE}>{title}</h2>
      {children}
    </Surface>
  );
}

function Step({ done, href, children }: { done: boolean; href: string; children: ReactNode }) {
  return (
    <li className="flex items-center gap-3 text-sm">
      <span
        aria-hidden
        className={cn(
          "flex size-5 shrink-0 items-center justify-center rounded-full border",
          done ? "border-primary bg-primary text-primary-foreground" : "border-input-strong",
        )}
      >
        {done ? <CheckIcon className="size-3" strokeWidth={2} /> : null}
      </span>
      {done ? (
        <span className="text-muted-foreground line-through">{children}</span>
      ) : (
        <Link
          href={href as Route}
          className="font-medium text-link underline-offset-4 hover:underline"
        >
          {children}
        </Link>
      )}
    </li>
  );
}

export default async function OverviewPage({ params }: { params: Promise<{ slug: string }> }) {
  const user = await requireUser();
  const client = await getSupabase();
  const organization = await currentOrganization(user.id, (await params).slug);
  if (!organization) notFound();

  const [members, { plan, subscription, seats }] = await Promise.all([
    listMembers(client, organization.id),
    getBilling(client, organization.id),
  ]);

  const base = `/o/${organization.slug}`;
  const manager = canManage(organization.role);
  const pastDue = subscription?.status === "past_due";
  const recent = [...members]
    .sort((a, b) => b.joinedAt.localeCompare(a.joinedAt))
    .slice(0, RECENT_MEMBERS);
  const invited = members.length > 1 || seats.pending > 0;
  const onboarding = manager && (!invited || plan === "free");

  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <div className="flex flex-col gap-1.5">
        <h1 className="text-[1.625rem] leading-tight font-bold tracking-tight">
          {organization.name}
        </h1>
        <p className="text-muted-foreground">
          You are {roleLabel(organization.role)} · {memberCountLabel(members.length)}
        </p>
      </div>

      {manager && pastDue ? (
        <Alert variant="destructive">
          Your last payment failed.{" "}
          <Link
            href={`${base}/billing` as Route}
            className="font-semibold underline underline-offset-4"
          >
            Update your payment method
          </Link>{" "}
          to keep the {PLANS[plan].name} plan.
        </Alert>
      ) : null}

      {onboarding ? (
        <Card title="Get started">
          <ul className="flex flex-col gap-2.5">
            <Step done={invited} href={`${base}/members`}>
              Invite your team
            </Step>
            <Step done={plan !== "free"} href={`${base}/billing`}>
              Choose a plan
            </Step>
          </ul>
        </Card>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2">
        <Card title="Plan and members">
          <p className="text-lg font-bold">{PLANS[plan].name} plan</p>
          <p className="text-sm text-muted-foreground">
            {seats.limit === null
              ? `${String(seats.used)} members used · Unlimited`
              : `${String(seats.used)} of ${String(seats.limit)} members used`}
          </p>
          {manager && plan !== "team" ? (
            <Link
              href={`${base}/billing` as Route}
              className={cn(buttonVariants({ variant: "outline" }), ACTION)}
            >
              Upgrade
            </Link>
          ) : null}
        </Card>

        {manager ? (
          <Card title="Pending invitations">
            <p className="text-lg font-bold">{seats.pending}</p>
            <p className="text-sm text-muted-foreground">
              {seats.pending === 0 ? "Nobody is waiting to join." : "Waiting for a reply."}
            </p>
            <Link
              href={`${base}/members?tab=invitations` as Route}
              className="w-fit text-sm font-medium text-link underline-offset-4 hover:underline"
            >
              View invitations
            </Link>
          </Card>
        ) : null}
      </div>

      {manager ? (
        <Card title="Quick actions">
          <div className="flex flex-wrap gap-2">
            <Link href={`${base}/members` as Route} className={cn(buttonVariants(), ACTION)}>
              Invite members
            </Link>
            <Link
              href={`${base}/billing` as Route}
              className={cn(buttonVariants({ variant: "outline" }), ACTION)}
            >
              Billing
            </Link>
            <Link
              href={`${base}/settings` as Route}
              className={cn(buttonVariants({ variant: "outline" }), ACTION)}
            >
              Settings
            </Link>
          </div>
        </Card>
      ) : null}

      <Card title="Recent members">
        <ul className="flex flex-col divide-y divide-divider">
          {recent.map((member) => (
            <li key={member.userId} className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0">
              <UserAvatar email={member.email} name={member.name} />
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate text-sm font-semibold">
                  {member.name ?? member.email}
                </span>
                <span className="text-xs text-muted-foreground">
                  Joined {formatDate(member.joinedAt)}
                </span>
              </span>
              <RolePill role={member.role} />
            </li>
          ))}
        </ul>
        <Link
          href={`${base}/members` as Route}
          className="w-fit text-sm font-medium text-link underline-offset-4 hover:underline"
        >
          View all members
        </Link>
      </Card>
    </div>
  );
}
