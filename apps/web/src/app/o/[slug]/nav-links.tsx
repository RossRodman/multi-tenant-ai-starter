"use client";

import Link from "next/link";
import type { Route } from "next";
import { usePathname } from "next/navigation";

import { AssistantIcon } from "@/components/icons/assistant-icon";
import { BillingIcon } from "@/components/icons/billing-icon";
import { MembersIcon } from "@/components/icons/members-icon";
import { OverviewIcon } from "@/components/icons/overview-icon";
import { SettingsIcon } from "@/components/icons/settings-icon";
// eslint-disable-next-line no-restricted-imports -- the one place the core registers the demo module
import { demoNavLinks } from "@/demo/nav";
import { cn } from "@/lib/utils";

export function NavLinks({ slug, showSettings }: { slug: string; showSettings: boolean }) {
  const pathname = usePathname();
  const base = `/o/${slug}`;
  const links = [
    { href: base, label: "Overview", icon: <OverviewIcon /> },
    { href: `${base}/assistant`, label: "Assistant", icon: <AssistantIcon /> },
    ...demoNavLinks(base),
    { href: `${base}/members`, label: "Members", icon: <MembersIcon /> },
    ...(showSettings
      ? [
          { href: `${base}/billing`, label: "Billing", icon: <BillingIcon /> },
          { href: `${base}/settings`, label: "Settings", icon: <SettingsIcon /> },
        ]
      : []),
  ];

  const isActive = (href: string) =>
    pathname === href || (href !== base && pathname.startsWith(`${href}/`));

  return (
    <nav aria-label="Organization" className="flex flex-col gap-0.5">
      {links.map(({ href, label, icon }) => (
        <Link
          key={href}
          href={href as Route}
          aria-current={isActive(href) ? "page" : undefined}
          className={cn(
            "flex items-center gap-3 rounded-[10px] px-3 py-2.5 text-sm font-medium hover:bg-hover",
            isActive(href) && "bg-accent font-semibold text-accent-foreground hover:bg-accent",
          )}
        >
          {icon}
          {label}
        </Link>
      ))}
    </nav>
  );
}
