import type { ComponentProps } from "react";

import { cn } from "@/lib/utils";

export type SvgProps = Omit<ComponentProps<"svg">, "children" | "viewBox">;

export function Icon({
  size = 20,
  className,
  strokeWidth = 1.6,
  children,
  ...props
}: SvgProps & { size?: 16 | 20; children: ComponentProps<"svg">["children"] }) {
  return (
    <svg
      viewBox={`0 0 ${String(size)} ${String(size)}`}
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden={props["aria-label"] ? undefined : true}
      className={cn("size-[18px] shrink-0", className)}
      {...props}
    >
      {children}
    </svg>
  );
}
