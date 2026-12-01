"use client";

import { useActionState } from "react";

import { TextLink } from "@/components/text-link";
import { Field, Feedback, SubmitButton } from "../auth-ui";
import { signInAction } from "../actions";
import { initialState } from "../form-state";

export function SignInForm({ next }: { next: string }) {
  const [state, action] = useActionState(signInAction, initialState);

  return (
    <form action={action} className="flex flex-col gap-4">
      <Feedback state={state} />
      <input type="hidden" name="next" value={next} />
      <Field
        label="Work email"
        placeholder="you@company.com"
        name="email"
        type="email"
        autoComplete="email"
        required
        defaultValue={state.email}
        error={state.fieldErrors?.email}
      />
      <Field
        label="Password"
        name="password"
        type="password"
        autoComplete="current-password"
        error={state.fieldErrors?.password}
        action={
          <TextLink href="/forgot-password" className="text-sm">
            Forgot password?
          </TextLink>
        }
      />
      <SubmitButton name="intent" value="password" pendingLabel="Logging in...">
        Log in
      </SubmitButton>
      <SubmitButton
        variant="link"
        name="intent"
        value="magic-link"
        formNoValidate
        className="self-center text-[15px] font-semibold"
      >
        Email me a magic link instead
      </SubmitButton>
      {state.error === "email_not_confirmed" ? (
        <SubmitButton
          variant="link"
          name="intent"
          value="resend"
          formNoValidate
          className="self-center text-[15px] font-semibold"
        >
          Resend confirmation email
        </SubmitButton>
      ) : null}
    </form>
  );
}
