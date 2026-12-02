"use client";

import type { Route } from "next";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export default function OrganizationPageNotFound() {
  const overview = usePathname().split("/").slice(0, 3).join("/");

  return (
    <div className="flex max-w-xl flex-col gap-4 py-12">
      <h1 className="text-[1.625rem] leading-tight font-bold tracking-tight">Page not found</h1>
      <p className="text-muted-foreground">
        The page may have been deleted, or the link may be wrong.
      </p>
      <Link
        href={overview as Route}
        className={cn(buttonVariants({ variant: "outline" }), "w-fit px-4")}
      >
        Back to overview
      </Link>
    </div>
  );
}
