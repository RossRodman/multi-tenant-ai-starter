import Link from "next/link";
import type { ReactNode } from "react";

import { signOutAction } from "@/app/(auth)/actions";
import { HeaderSlot, PageShell } from "@/components/page-shell";
import { Button, buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const HEADER_BUTTON = "h-11 w-auto rounded-[10px] px-4 text-[15px] font-semibold text-foreground";

export default function AccountLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <PageShell className="max-w-[45rem]">
      <HeaderSlot>
        <Link href="/app" className={cn(buttonVariants({ variant: "outline" }), HEADER_BUTTON)}>
          Choose organization
        </Link>
        <form action={signOutAction}>
          <Button type="submit" variant="outline" className={HEADER_BUTTON}>
            Log out
          </Button>
        </form>
      </HeaderSlot>
      {children}
    </PageShell>
  );
}
