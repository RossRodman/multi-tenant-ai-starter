"use client";

import Link from "next/link";
import type { Route } from "next";

import type { MembershipRole } from "@repo/db";

import { OrganizationAvatar } from "@/components/avatar";
import { CheckIcon } from "@/components/icons/check-icon";
import { ChevronsUpDownIcon } from "@/components/icons/chevrons-up-down-icon";
import { PlusIcon } from "@/components/icons/plus-icon";
import { memberCountLabel } from "@/lib/format";
import { roleLabel } from "@/lib/roles";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export function OrganizationSwitcher({
  current,
  organizations,
  pendingInvitations,
}: {
  current: { name: string; slug: string; role: MembershipRole };
  organizations: {
    id: string;
    name: string;
    slug: string;
    role: MembershipRole;
    memberCount: number;
  }[];
  pendingInvitations: number;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className="flex min-w-0 flex-1 items-center gap-2.5 rounded-xl border border-input bg-background p-2 text-left outline-none hover:bg-hover focus-visible:ring-2 focus-visible:ring-ring">
        <OrganizationAvatar name={current.name} />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-sm font-semibold">{current.name}</span>
          <span className="text-xs text-muted-foreground">{roleLabel(current.role)}</span>
        </span>
        <ChevronsUpDownIcon className="size-4 text-muted-foreground" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start">
        <DropdownMenuLabel>Organizations</DropdownMenuLabel>
        {organizations.map((organization) => (
          <DropdownMenuItem key={organization.id} asChild>
            <Link href={`/o/${organization.slug}` as Route}>
              <OrganizationAvatar name={organization.name} />
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate text-sm font-semibold">{organization.name}</span>
                <span className="text-xs text-muted-foreground">
                  {roleLabel(organization.role)} · {memberCountLabel(organization.memberCount)}
                </span>
              </span>
              {organization.slug === current.slug ? (
                <CheckIcon
                  aria-label="Current organization"
                  role="img"
                  className="size-4 text-link"
                />
              ) : null}
            </Link>
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        {pendingInvitations > 0 ? (
          <DropdownMenuItem asChild>
            <Link href="/app">Pending invitations ({pendingInvitations})</Link>
          </DropdownMenuItem>
        ) : null}
        <DropdownMenuItem asChild>
          <Link href="/app/new">
            <PlusIcon className="size-4" />
            Create organization
          </Link>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
