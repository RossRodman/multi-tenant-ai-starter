"use client";

import { useState } from "react";
import type { ReactNode } from "react";

import { MenuIcon } from "@/components/icons/menu-icon";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";

export function MobileNav({ switcher, children }: { switcher: ReactNode; children: ReactNode }) {
  const [open, setOpen] = useState(false);

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <div className="flex items-center gap-2 border-b border-input bg-background px-3 py-2 md:hidden">
        {switcher}
        <SheetTrigger
          aria-label="Open menu"
          className="flex size-9 shrink-0 items-center justify-center rounded-lg hover:bg-hover focus-visible:ring-2 focus-visible:ring-ring"
        >
          <MenuIcon className="size-5" />
        </SheetTrigger>
      </div>
      <SheetContent
        onClick={(event) => {
          if (event.target instanceof Element && event.target.closest("a")) setOpen(false);
        }}
      >
        <SheetTitle className="sr-only">Menu</SheetTitle>
        {children}
      </SheetContent>
    </Sheet>
  );
}
