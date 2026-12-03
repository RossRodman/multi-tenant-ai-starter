"use client";

import { useActionState, useState } from "react";

import { Alert } from "@/components/ui/alert";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { roleLabel } from "@/lib/roles";
import type { MembershipRole } from "@repo/db";

import { transferOwnershipAction } from "../actions";

export interface TransferCandidate {
  userId: string;
  label: string;
  role: MembershipRole;
}

export function TransferDialog({
  slug,
  candidates,
}: {
  slug: string;
  candidates: TransferCandidate[];
}) {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState(transferOwnershipAction, {});

  if (candidates.length === 0) {
    return (
      <div className="flex items-center gap-3">
        <Button type="button" variant="outline" disabled className="w-auto px-4">
          Transfer ownership
        </Button>
        <span className="text-sm text-muted-foreground">Invite someone first</span>
      </div>
    );
  }

  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogTrigger asChild>
        <Button type="button" variant="outline" className="w-auto px-4">
          Transfer ownership
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogTitle className="text-lg font-semibold">Transfer ownership</AlertDialogTitle>
        <AlertDialogDescription className="text-muted-foreground">
          The person you choose becomes an Owner. You become an Admin.
        </AlertDialogDescription>
        <form action={action} className="flex flex-col gap-4">
          <input type="hidden" name="slug" value={slug} />
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="new-owner">New owner</Label>
            <NativeSelect id="new-owner" name="user_id" required className="w-full">
              {candidates.map(({ userId, label, role }) => (
                <option key={userId} value={userId}>
                  {label} ({roleLabel(role)})
                </option>
              ))}
            </NativeSelect>
          </div>
          {state.error ? <Alert variant="destructive">{state.error}</Alert> : null}
          <div className="flex justify-end gap-2">
            <AlertDialogCancel asChild>
              <Button type="button" variant="outline" className="w-auto px-4">
                Cancel
              </Button>
            </AlertDialogCancel>
            <Button type="submit" disabled={pending} className="w-auto px-4">
              {pending ? "Transferring..." : "Transfer ownership"}
            </Button>
          </div>
        </form>
      </AlertDialogContent>
    </AlertDialog>
  );
}
