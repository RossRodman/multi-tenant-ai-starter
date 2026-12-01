import type { ComponentProps } from "react";

import { cn } from "@/lib/utils";

export function EmptyState({ className, ...props }: ComponentProps<"section">) {
  return (
    <section
      className={cn(
        "rounded-2xl border border-dashed border-input-strong bg-background px-6",
        className,
      )}
      {...props}
    />
  );
}
