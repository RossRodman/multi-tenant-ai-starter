import type { ReactNode } from "react";

import { Icon } from "@/components/icons/icon";

export function IconTile({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <span
      aria-hidden
      className="flex size-12 items-center justify-center rounded-xl bg-accent text-accent-foreground"
    >
      <Icon className="size-6">{children}</Icon>
    </span>
  );
}
