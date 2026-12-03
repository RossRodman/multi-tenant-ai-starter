import { Fragment } from "react";

import { CheckIcon } from "@/components/icons/check-icon";
import { cn } from "@/lib/utils";

const STEPS = ["Account", "Organization", "Team", "Done"] as const;

export type Step = (typeof STEPS)[number];

export function Stepper({ current }: { current: Step }) {
  const currentIndex = STEPS.indexOf(current);
  return (
    <ol className="flex items-center gap-2 text-xs">
      {STEPS.map((step, index) => {
        const done = index < currentIndex;
        const active = index === currentIndex;
        return (
          <Fragment key={step}>
            {index > 0 ? (
              <li
                aria-hidden
                className={cn("h-px w-4 sm:w-6", done || active ? "bg-primary" : "bg-input")}
              />
            ) : null}
            <li
              aria-current={active ? "step" : undefined}
              className={cn(
                "flex items-center gap-1.5",
                active ? "font-semibold" : "text-muted-foreground",
              )}
            >
              <span
                aria-hidden
                className={cn(
                  "flex size-5 shrink-0 items-center justify-center rounded-full border text-[11px]",
                  done && "border-primary bg-primary text-primary-foreground",
                  active && "border-ring text-link",
                  !done && !active && "border-input",
                )}
              >
                {done ? <CheckIcon strokeWidth={2} className="size-3" /> : index + 1}
              </span>
              <span className="hidden sm:inline">{step}</span>
              <span className="sr-only sm:hidden">{step}</span>
            </li>
          </Fragment>
        );
      })}
    </ol>
  );
}
