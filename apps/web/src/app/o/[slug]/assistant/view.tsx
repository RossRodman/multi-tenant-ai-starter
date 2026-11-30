import { PLANS } from "@repo/billing/plans";
import type { Route } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";

import { buttonVariants } from "@/components/ui/button";
import { formatDate } from "@/lib/format";
import type { TranscriptItem } from "@/lib/assistant-transcript";
import { usageNotice } from "@/lib/assistant-usage";
import type { AiUsage, UsageNotice } from "@/lib/assistant-usage";
import { canManage } from "@/lib/roles";
import { cn } from "@/lib/utils";
import { assistantPageContext } from "@/server/ai/context";
import { assistantCopy } from "@/server/ai/domain";
import { agentDomain } from "@/server/ai/tools";
import { getAiUsage } from "@/server/ai/usage";
import { getBilling } from "@/server/billing";

import { Chat } from "./chat";

function Locked({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex max-w-xl flex-col gap-4 rounded-2xl border border-dashed border-foreground/25 bg-background px-6 py-12">
      <h1 className="text-xl font-bold">{title}</h1>
      <div className="flex flex-col gap-4 leading-relaxed text-muted-foreground">{children}</div>
    </section>
  );
}

function Notice({
  notice,
  usage,
  billing,
}: {
  notice: UsageNotice;
  usage: AiUsage;
  billing: Route;
}) {
  const used = `You've used all ${usage.limit.toLocaleString("en")} AI messages this month · resets ${formatDate(usage.resetsOn.toISOString())}`;

  return (
    <div
      role="status"
      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-input bg-background px-4 py-3 text-sm"
    >
      {notice.kind === "upgrade" ? (
        <>
          <p>{used}</p>
          <div className="flex flex-wrap gap-2">
            <Link href={billing} className={cn(buttonVariants(), "w-auto")}>
              Upgrade to {PLANS[notice.next].name}
            </Link>
            <Link href={billing} className={cn(buttonVariants({ variant: "outline" }), "w-auto")}>
              Compare plans
            </Link>
          </div>
        </>
      ) : (
        <p>{notice.kind === "ask_owner" ? `${used}. Ask an owner to upgrade the plan.` : used}</p>
      )}
    </div>
  );
}

export async function AssistantView({
  slug,
  conversation,
}: {
  slug: string;
  conversation?: { id: string; items: TranscriptItem[] };
}) {
  const context = await assistantPageContext(slug);
  const { organization, client } = context;

  if (!context.ok) {
    return (
      <Locked title="The assistant isn't configured">
        <p>
          {canManage(organization.role)
            ? "Set ANTHROPIC_API_KEY to enable it."
            : "Ask an owner or admin to set it up."}
        </p>
      </Locked>
    );
  }

  const usage = await getAiUsage(client, organization.id);
  if (!usage) notFound();

  const plan = usage.used >= usage.limit ? (await getBilling(client, organization.id)).plan : null;
  const { left, notice } = usageNotice(usage, plan, organization.role);

  return (
    <Chat
      slug={organization.slug}
      left={left}
      copy={assistantCopy(agentDomain)}
      conversationId={conversation?.id ?? null}
      initialItems={conversation?.items ?? []}
      notice={
        notice && (
          <Notice
            notice={notice}
            usage={usage}
            billing={`/o/${organization.slug}/billing` as Route}
          />
        )
      }
    />
  );
}
