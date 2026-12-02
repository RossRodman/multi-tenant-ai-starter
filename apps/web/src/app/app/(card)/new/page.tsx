import { HeaderSlot } from "@/components/page-shell";
import { Stepper } from "@/components/stepper";
import { getServerEnv } from "@/server/env";
import { requireUser } from "@/server/session";

import { CreateOrganizationForm } from "../../create-organization-form";

export default async function NewOrganizationPage() {
  await requireUser();

  return (
    <>
      <HeaderSlot>
        <Stepper current="Organization" />
      </HeaderSlot>
      <CreateOrganizationForm
        title="Create your organization"
        host={new URL(getServerEnv().appUrl).host}
      />
    </>
  );
}
