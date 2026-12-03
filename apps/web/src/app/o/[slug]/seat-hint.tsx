"use client";

import type { Route } from "next";
import Link from "next/link";

import type { SeatUsage } from "@/lib/billing";
import { seatsFull } from "@/lib/billing";
import { memberCountLabel } from "@/lib/format";

export interface SeatDemand {
  typed: number;
  adds: number;
}

export const noSeatDemand: SeatDemand = { typed: 0, adds: 0 };

export interface KnownEmails {
  pending: readonly string[];
  members: readonly string[];
}

export function seatDemand(values: readonly string[], known: KnownEmails): SeatDemand {
  const typed = new Set(values.map((value) => value.trim().toLowerCase()).filter(Boolean));
  const taken = new Set([...known.pending, ...known.members].map((email) => email.toLowerCase()));
  return { typed: typed.size, adds: [...typed].filter((email) => !taken.has(email)).length };
}

export function formSeatDemand(form: HTMLFormElement, known: KnownEmails) {
  const values = new FormData(form)
    .getAll("email")
    .filter((value): value is string => typeof value === "string");
  return seatDemand(values, known);
}

export function seatsBlocked(seats: SeatUsage, { typed, adds }: SeatDemand) {
  return (
    seats.limit !== null && (seats.used + adds > seats.limit || (typed === 0 && seatsFull(seats)))
  );
}

function UpgradePrompt({ slug, isOwner }: { slug: string; isOwner: boolean }) {
  return isOwner ? (
    <Link
      href={`/o/${slug}/billing` as Route}
      className="font-semibold underline-offset-4 hover:underline"
    >
      Upgrade to invite more
    </Link>
  ) : (
    "Ask an owner to upgrade."
  );
}

export function SeatHint({
  seats,
  demand,
  slug,
  isOwner,
}: {
  seats: SeatUsage;
  demand: SeatDemand;
  slug: string;
  isOwner: boolean;
}) {
  if (seats.limit === null) return null;

  if (demand.typed === 0 && seatsFull(seats)) {
    return (
      <p role="status" className="text-sm text-destructive">
        {String(seats.used)} of {String(seats.limit)} members used.{" "}
        <UpgradePrompt slug={slug} isOwner={isOwner} />
      </p>
    );
  }

  if (demand.typed === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        {String(seats.used)} of {String(seats.limit)} members used.
      </p>
    );
  }

  if (demand.adds === 0) {
    const over = seats.used > seats.limit;
    return (
      <p
        role="status"
        className={over ? "text-sm text-destructive" : "text-sm text-muted-foreground"}
      >
        No new member is counted. {String(seats.used)} of {String(seats.limit)} members used.
        {over ? (
          <>
            {" "}
            <UpgradePrompt slug={slug} isOwner={isOwner} />
          </>
        ) : null}
      </p>
    );
  }

  const after = seats.used + demand.adds;
  const over = after > seats.limit;
  return (
    <p
      role="status"
      className={over ? "text-sm text-destructive" : "text-sm text-muted-foreground"}
    >
      This adds {memberCountLabel(demand.adds)}. You will use {String(after)} of{" "}
      {String(seats.limit)} members.
      {over ? (
        <>
          {" "}
          <UpgradePrompt slug={slug} isOwner={isOwner} />
        </>
      ) : null}
    </p>
  );
}
