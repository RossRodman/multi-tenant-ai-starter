import type { Route } from "next";
import Link from "next/link";

import { canManage } from "@/lib/roles";
import { cn } from "@/lib/utils";
import type { MembershipRole } from "@repo/db";

export function SettingsTabs({
  slug,
  role,
  current,
}: {
  slug: string;
  role: MembershipRole;
  current: "organization" | "account";
}) {
  const tabs = [
    ...(canManage(role)
      ? [{ id: "organization", label: "Organization", href: `/o/${slug}/settings` }]
      : []),
    { id: "account", label: "Account", href: `/o/${slug}/settings/account` },
  ] as const;

  return (
    <nav aria-label="Settings sections" className="flex gap-5 border-b border-input">
      {tabs.map(({ id, label, href }) => (
        <Link
          key={id}
          href={href as Route}
          aria-current={current === id ? "page" : undefined}
          className={cn(
            "flex min-h-11 items-center border-b-2 px-1 text-[15px]",
            current === id
              ? "border-ring font-semibold"
              : "border-transparent font-medium text-muted-foreground hover:text-foreground",
          )}
        >
          {label}
        </Link>
      ))}
    </nav>
  );
}
