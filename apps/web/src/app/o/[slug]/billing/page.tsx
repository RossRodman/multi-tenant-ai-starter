import type { Route } from "next";
import { notFound, redirect } from "next/navigation";

import { Alert } from "@/components/ui/alert";
import { canManage } from "@/lib/roles";
import { isBillingConfigured } from "@/server/billing";
import { currentOrganization } from "@/server/organizations";
import { requireUser } from "@/server/session";

import { BillingEmailCard } from "./billing-email-card";
import { CurrentPlanCard } from "./current-plan-card";
import { finishCheckout } from "./finish-checkout";
import { InvoicesCard } from "./invoices-card";
import { loadBillingPage } from "./load-billing";
import { PastDueBanner } from "./past-due-banner";
import { PaymentMethodCard } from "./payment-method-card";
import { PlanCards } from "./plan-cards";
import { billingStatusMessages, isBillingStatus } from "./status";

export default async function BillingPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ status?: string | string[]; session_id?: string | string[] }>;
}) {
  const user = await requireUser();
  const organization = await currentOrganization(user.id, (await params).slug);
  if (!organization) notFound();
  if (!canManage(organization.role)) redirect(`/o/${organization.slug}` as Route);

  const isOwner = organization.role === "owner";
  const configured = isBillingConfigured();
  const { status, session_id: sessionId } = await searchParams;

  if (sessionId !== undefined) {
    if (isOwner && configured) await finishCheckout(sessionId, organization);
    redirect(`/o/${organization.slug}/billing` as Route);
  }

  const data = await loadBillingPage(organization, configured);
  const { plan, interval, subscription, account, cancelling } = data;
  const canChange = isOwner && configured;
  const canManageAccount = canChange && Boolean(account);
  const notice =
    typeof status === "string" && isBillingStatus(status) ? billingStatusMessages[status] : null;

  return (
    <div className="flex max-w-6xl flex-col gap-6">
      {data.pastDue ? (
        <PastDueBanner
          slug={organization.slug}
          isOwner={isOwner}
          canChange={canChange}
          cardSummary={data.cardSummary}
          failedInvoice={data.failedInvoice}
        />
      ) : null}

      <div className="flex flex-col gap-1.5">
        <h1 className="text-[1.625rem] leading-tight font-bold tracking-tight">Billing</h1>
        <p className="text-muted-foreground">Subscription and invoices for {organization.name}.</p>
      </div>

      {notice ? <Alert variant="destructive">{notice}</Alert> : null}
      {!configured ? (
        <Alert variant="destructive">
          Billing is not configured.{" "}
          {isOwner ? "Set the Stripe and Supabase secret keys to enable it." : "Ask an owner."}
        </Alert>
      ) : null}
      {data.accountFailed ? (
        <Alert variant="destructive">Invoices and payment details could not be loaded.</Alert>
      ) : null}
      {!isOwner ? (
        <p className="text-sm text-muted-foreground">
          Only owners can change the plan or payment details.
        </p>
      ) : null}

      <div className="flex flex-wrap items-start gap-4">
        <div className="flex min-w-0 flex-[2_1_32rem] flex-col gap-4">
          <CurrentPlanCard slug={organization.slug} canManage={canManageAccount} data={data} />
          <PlanCards
            slug={organization.slug}
            current={plan}
            currentInterval={interval}
            hasSubscription={subscription !== null}
            cancelling={cancelling}
            canChange={canChange}
          />
          <InvoicesCard invoices={account?.invoices} />
        </div>

        <div className="flex min-w-0 flex-[1_1_18rem] flex-col gap-4">
          <PaymentMethodCard
            slug={organization.slug}
            canManage={canManageAccount}
            card={account?.card}
            cardSummary={data.cardSummary}
          />
          <BillingEmailCard
            slug={organization.slug}
            canManage={canManageAccount}
            email={account?.email}
          />
        </div>
      </div>
    </div>
  );
}
