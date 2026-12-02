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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export interface ConfirmState {
  error?: string;
}

export function TypedConfirmDialog({
  triggerLabel,
  title,
  description,
  expected,
  ignoreCase = false,
  inputLabel,
  confirmLabel,
  fields = {},
  disabled = false,
  action,
}: {
  triggerLabel: string;
  title: string;
  description: string;
  expected: string;
  ignoreCase?: boolean;
  inputLabel: string;
  confirmLabel: string;
  fields?: Record<string, string>;
  disabled?: boolean;
  action: (prev: ConfirmState, formData: FormData) => Promise<ConfirmState>;
}) {
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [state, formAction, pending] = useActionState(action, {});

  const normalize = (value: string) => (ignoreCase ? value.trim().toLowerCase() : value);
  const matches = normalize(typed) === normalize(expected);

  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setTyped("");
      }}
    >
      <AlertDialogTrigger asChild>
        <Button type="button" variant="destructive" disabled={disabled} className="w-auto px-4">
          {triggerLabel}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogTitle className="text-lg font-semibold">{title}</AlertDialogTitle>
        <AlertDialogDescription className="text-muted-foreground">
          {description}
        </AlertDialogDescription>
        <form action={formAction} className="flex flex-col gap-4">
          {Object.entries(fields).map(([name, value]) => (
            <input key={name} type="hidden" name={name} value={value} />
          ))}
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="confirmation">{inputLabel}</Label>
            <Input
              id="confirmation"
              name="confirmation"
              value={typed}
              onChange={(event) => {
                setTyped(event.target.value);
              }}
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
            />
          </div>
          {state.error ? <Alert variant="destructive">{state.error}</Alert> : null}
          <div className="flex justify-end gap-2">
            <AlertDialogCancel asChild>
              <Button type="button" variant="outline" className="w-auto px-4">
                Cancel
              </Button>
            </AlertDialogCancel>
            <Button
              type="submit"
              variant="destructive"
              disabled={!matches || pending}
              className="w-auto px-4"
            >
              {pending ? "Working..." : confirmLabel}
            </Button>
          </div>
        </form>
      </AlertDialogContent>
    </AlertDialog>
  );
}
