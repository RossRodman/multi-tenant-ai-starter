import { notFound } from "next/navigation";

import { liveInvitationEmails } from "@/lib/billing";
import { canManage } from "@/lib/roles";
import { getBilling } from "@/server/billing";
import { listPendingInvitations } from "@/server/invitations";
import { listMembers } from "@/server/members";
import { currentOrganization } from "@/server/organizations";
import { requireUser } from "@/server/session";
import { getSupabase } from "@/server/supabase/client";

import { TeamStep } from "./team-step";

export default async function TeamStepPage({ params }: { params: Promise<{ slug: string }> }) {
  const user = await requireUser();
  const organization = await currentOrganization(user.id, (await params).slug);
  if (!organization || !canManage(organization.role)) notFound();

  const client = await getSupabase();
  const [{ seats }, pending, members] = await Promise.all([
    getBilling(client, organization.id),
    listPendingInvitations(client, organization.id),
    listMembers(client, organization.id),
  ]);
  return (
    <TeamStep
      slug={organization.slug}
      viewerRole={organization.role}
      seats={seats}
      known={{
        pending: liveInvitationEmails(pending, new Date()),
        members: members.map((member) => member.email),
      }}
    />
  );
}
