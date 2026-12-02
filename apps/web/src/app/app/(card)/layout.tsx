import Link from "next/link";
import type { ReactNode } from "react";

import { PageShell } from "@/components/page-shell";
import { requireUser } from "@/server/session";

import { SignOutForm } from "../sign-out-form";

export default async function AppLayout({ children }: Readonly<{ children: ReactNode }>) {
  const user = await requireUser();
  return (
    <PageShell className="max-w-[30rem]">
      {children}
      <div className="flex items-center justify-between gap-4">
        <span className="flex min-w-0 flex-col">
          <span className="truncate text-sm text-muted-foreground">{user.email}</span>
          <Link
            href="/app/account"
            className="w-fit text-sm text-link underline-offset-4 hover:underline"
          >
            Account settings
          </Link>
        </span>
        <SignOutForm />
      </div>
    </PageShell>
  );
}
