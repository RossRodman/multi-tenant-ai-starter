"use client";

import { useActionState } from "react";

import { Field, SubmitButton } from "@/app/(auth)/auth-ui";
import { TypedConfirmDialog } from "@/components/typed-confirm-dialog";
import { Alert } from "@/components/ui/alert";
import { NAME_MAX } from "@/lib/slug";

import {
  changePasswordAction,
  deleteAccountAction,
  saveProfileAction,
  sendPasswordLinkAction,
} from "./actions";
import { accountInitialState } from "./form-state";

export function ProfileForm({ name, email }: { name: string; email: string }) {
  const [state, action] = useActionState(saveProfileAction, accountInitialState);

  return (
    <form action={action} className="flex flex-col gap-4">
      <Field
        label="Full name"
        name="name"
        required
        maxLength={NAME_MAX}
        autoComplete="name"
        defaultValue={state.name ?? name}
        error={state.fieldErrors?.name}
      />
      <div className="flex flex-col gap-1.5">
        <span className="text-sm font-semibold">Email</span>
        <div className="flex items-center gap-3">
          <span className="flex h-11 min-w-0 flex-1 items-center rounded-[10px] border border-input-strong bg-canvas px-3 text-muted-foreground">
            <span className="truncate">{email}</span>
          </span>
          <span className="inline-flex shrink-0 items-center rounded-full bg-success-muted px-2.5 py-0.5 text-xs font-semibold text-success-muted-foreground">
            Verified
          </span>
        </div>
      </div>
      {state.error ? <Alert variant="destructive">{state.error}</Alert> : null}
      {state.saved ? <Alert>Saved.</Alert> : null}
      <SubmitButton pendingLabel="Saving..." className="w-auto self-end px-4">
        Save changes
      </SubmitButton>
    </form>
  );
}

export function PasswordForm() {
  const [state, action] = useActionState(changePasswordAction, accountInitialState);

  return (
    <form action={action} className="flex flex-col gap-4">
      <Field
        label="Current password"
        name="current"
        type="password"
        autoComplete="current-password"
        required
        error={state.fieldErrors?.current}
      />
      <div className="flex flex-col gap-1.5">
        <Field
          label="New password"
          name="next"
          type="password"
          autoComplete="new-password"
          required
          minLength={8}
          error={state.fieldErrors?.next}
        />
        <p className="text-sm text-muted-foreground">At least 8 characters.</p>
      </div>
      {state.error ? <Alert variant="destructive">{state.error}</Alert> : null}
      {state.saved ? <Alert>Password updated.</Alert> : null}
      <SubmitButton variant="outline" pendingLabel="Updating..." className="w-auto self-end px-4">
        Update password
      </SubmitButton>
    </form>
  );
}

export function PasswordLinkForm() {
  const [state, action] = useActionState(sendPasswordLinkAction, accountInitialState);

  return (
    <form action={action} className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <p className="text-sm text-muted-foreground">
          No password yet? We can email you a link to set one.
        </p>
        <SubmitButton variant="outline" pendingLabel="Sending..." className="w-auto px-4">
          Send link
        </SubmitButton>
      </div>
      {state.error ? <Alert variant="destructive">{state.error}</Alert> : null}
      {state.saved ? <Alert>Check your email for the link.</Alert> : null}
    </form>
  );
}

export function DeleteAccount({ email, blocked }: { email: string; blocked: boolean }) {
  return (
    <TypedConfirmDialog
      triggerLabel="Delete account"
      title="Delete your account?"
      description="This removes your account and your memberships. This cannot be undone."
      expected={email}
      ignoreCase
      inputLabel={`Type ${email} to confirm`}
      confirmLabel="Delete account"
      disabled={blocked}
      action={deleteAccountAction}
    />
  );
}
