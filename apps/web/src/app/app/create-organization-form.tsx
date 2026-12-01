"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { flushSync } from "react-dom";

import { OnboardingCard } from "@/components/onboarding-card";
import { SlugPrefix } from "@/components/slug-prefix";
import { Alert } from "@/components/ui/alert";
import { buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { SLUG_MAX, SLUG_MIN, SLUG_PATTERN, toSlug } from "@/lib/slug";

import { Field, SubmitButton } from "../(auth)/auth-ui";
import { createOrganizationAction } from "./actions";
import { errorMessages, initialState } from "./form-state";

function suggestSlug(name: string) {
  const slug = toSlug(name);
  return slug.length >= SLUG_MIN ? slug : "";
}

function normalizeSlug(value: string) {
  return value.trim().toLowerCase();
}

export function CreateOrganizationForm({ title, host }: { title: string; host: string }) {
  const [state, action] = useActionState(createOrganizationAction, initialState);
  const [name, setName] = useState(state.values?.name ?? "");
  const [slug, setSlug] = useState(state.values?.slug ?? "");
  const [following, setFollowing] = useState(slug === suggestSlug(name));
  const slugError = state.fieldErrors?.slug;

  function commitSlug() {
    const normalized = normalizeSlug(slug);
    setSlug(normalized);
    if (normalized === "") setFollowing(true);
  }

  return (
    <OnboardingCard
      title={title}
      description="An organization holds your team, projects and billing."
    >
      <form action={action} className="flex flex-col gap-5">
        <Field
          label="Organization name"
          name="name"
          placeholder="Acme, Inc."
          autoComplete="organization"
          required
          value={name}
          onChange={(event) => {
            setName(event.target.value);
            if (following) setSlug(suggestSlug(event.target.value));
          }}
          error={state.fieldErrors?.name}
        />
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="slug">Workspace URL</Label>
          <div className="group flex">
            <SlugPrefix>{host}/o/</SlugPrefix>
            <Input
              id="slug"
              name="slug"
              placeholder="acme"
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              maxLength={SLUG_MAX}
              minLength={SLUG_MIN}
              pattern={SLUG_PATTERN.source}
              aria-invalid={slugError ? true : undefined}
              aria-describedby={slugError ? "slug-error" : undefined}
              value={slug}
              onChange={(event) => {
                setSlug(event.target.value);
                setFollowing(event.target.value === "");
              }}
              onBlur={commitSlug}
              onKeyDown={(event) => {
                if (event.key === "Enter") flushSync(commitSlug);
              }}
              className="min-w-0 flex-1 rounded-l-none"
            />
          </div>
          {slugError ? (
            <p id="slug-error" className="text-sm text-destructive">
              {slugError}
            </p>
          ) : (
            <p className="text-sm text-muted-foreground">
              Lowercase letters, numbers and dashes. You can change this later in settings.
            </p>
          )}
        </div>
        {state.error ? <Alert variant="destructive">{errorMessages[state.error]}</Alert> : null}
        <div className="flex gap-2">
          <Link
            href="/app"
            className={cn(
              buttonVariants({ variant: "outline" }),
              "h-11 w-auto rounded-[10px] px-5 text-[15px] font-semibold",
            )}
          >
            Back
          </Link>
          <SubmitButton pendingLabel="Creating..." className="flex-1">
            Create organization
          </SubmitButton>
        </div>
      </form>
    </OnboardingCard>
  );
}
