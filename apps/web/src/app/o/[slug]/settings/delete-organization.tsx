"use client";

import { TypedConfirmDialog } from "@/components/typed-confirm-dialog";

import { deleteOrganizationAction } from "../actions";

export function DeleteOrganization({ slug, name }: { slug: string; name: string }) {
  return (
    <TypedConfirmDialog
      triggerLabel="Delete organization"
      title={`Delete ${name}?`}
      description="This permanently deletes the organization, its members and data. Its subscription is cancelled immediately and unused time is not refunded. This cannot be undone."
      expected={slug}
      inputLabel={`Type ${slug} to confirm`}
      confirmLabel="Delete organization"
      fields={{ slug }}
      action={deleteOrganizationAction}
    />
  );
}
