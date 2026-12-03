"use client";

import { useActionState } from "react";

import { SubmitButton } from "@/app/(auth)/auth-ui";
import { Alert } from "@/components/ui/alert";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NAME_MAX, SLUG_MAX, SLUG_MIN, SLUG_PATTERN } from "@/lib/slug";

import { updateOrganizationProfileAction } from "../actions";
import { profileInitialState, settingsErrorMessages } from "../form-state";

export function ProfileForm({ slug, name, host }: { slug: string; name: string; host: string }) {
  const [state, action] = useActionState(updateOrganizationProfileAction, profileInitialState);
  const nameError = state.fieldErrors?.name;
  const slugError = state.fieldErrors?.slug;

  return (
    <form action={action} className="flex flex-col gap-4">
      <input type="hidden" name="slug" value={slug} />
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="name">Organization name</Label>
        <Input
          id="name"
          name="name"
          required
          maxLength={NAME_MAX}
          autoComplete="organization"
          defaultValue={state.values?.name ?? name}
          aria-invalid={nameError ? true : undefined}
          aria-describedby={nameError ? "name-error" : undefined}
        />
        {nameError ? (
          <p id="name-error" className="text-sm text-destructive">
            {nameError}
          </p>
        ) : null}
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="new-slug">Workspace URL</Label>
        <div className="group flex">
          <span
            aria-hidden
            className="flex items-center rounded-l-lg border border-r-0 border-input bg-hover px-3 text-muted-foreground group-has-[input[aria-invalid=true]]:border-destructive"
          >
            {host}/o/
          </span>
          <Input
            id="new-slug"
            name="new_slug"
            required
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            maxLength={SLUG_MAX}
            minLength={SLUG_MIN}
            pattern={SLUG_PATTERN.source}
            defaultValue={state.values?.slug ?? slug}
            aria-invalid={slugError ? true : undefined}
            aria-describedby="slug-hint"
            className="min-w-0 flex-1 rounded-l-none"
          />
        </div>
        <p
          id="slug-hint"
          className={slugError ? "text-sm text-destructive" : "text-sm text-muted-foreground"}
        >
          {slugError ??
            "Links with the old slug will stop working, and another organization can take it."}
        </p>
      </div>
      {state.error ? (
        <Alert variant="destructive">{settingsErrorMessages[state.error]}</Alert>
      ) : null}
      {state.saved ? <Alert>Saved.</Alert> : null}
      <SubmitButton pendingLabel="Saving..." className="w-auto self-start px-4">
        Save changes
      </SubmitButton>
    </form>
  );
}
