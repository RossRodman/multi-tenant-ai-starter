import type { ReactNode } from "react";

export function SlugPrefix({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <span
      aria-hidden
      className="flex items-center rounded-l-[10px] border border-r-0 border-input-strong bg-hover px-3 text-muted-foreground group-has-[input[aria-invalid=true]]:border-destructive"
    >
      {children}
    </span>
  );
}
