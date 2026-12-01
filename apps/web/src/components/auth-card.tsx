import type { ReactNode } from "react";

import { IconTile } from "@/components/icon-tile";
import { cn } from "@/lib/utils";

export function AuthCard({
  children,
  className,
}: Readonly<{ children: ReactNode; className?: string }>) {
  return (
    <div
      className={cn(
        "flex flex-col gap-5 rounded-[20px] border border-input bg-background p-6 sm:p-9",
        className,
      )}
    >
      {children}
    </div>
  );
}

export function AuthCardHeader({
  title,
  description,
  icon = false,
}: Readonly<{ title: string; description?: ReactNode; icon?: boolean }>) {
  return (
    <div className="flex flex-col gap-3">
      {icon ? (
        <IconTile>
          <circle cx="7" cy="13" r="3" />
          <path d="M9.2 10.8 16 4M13.5 6.5l2 2" />
        </IconTile>
      ) : null}
      <div className="flex flex-col gap-1.5">
        <h1 className="text-[1.75rem] leading-tight font-bold">{title}</h1>
        {description ? <p className="text-[15px] text-muted-foreground">{description}</p> : null}
      </div>
    </div>
  );
}
