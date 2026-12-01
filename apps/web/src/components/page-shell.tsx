import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

import { Logo } from "./logo";

export function PageShell({
  children,
  className,
}: Readonly<{ children: ReactNode; className?: string }>) {
  return (
    <div className="relative min-h-screen bg-canvas px-4 py-6 sm:px-10">
      <Logo large />
      <main className={cn("mx-auto mt-8 flex w-full max-w-[27.5rem] flex-col gap-6", className)}>
        {children}
      </main>
    </div>
  );
}

export function HeaderSlot({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground sm:absolute sm:top-6 sm:right-10 sm:min-h-7">
      {children}
    </div>
  );
}
