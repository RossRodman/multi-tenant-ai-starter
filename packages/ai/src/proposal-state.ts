export const STORED_STATUSES = [
  "pending",
  "confirming",
  "confirmed",
  "failed",
  "cancelled",
] as const;

export type StoredStatus = (typeof STORED_STATUSES)[number];

export type CardState =
  "pending" | "confirming" | "done" | "cancelled" | "failed" | "expired" | "unfinished";

const EXPIRED =
  "The proposal expired without a decision. The change was not made; propose it again if the user still wants it.";

const OUTCOME: Record<Exclude<StoredStatus, "pending">, string> = {
  confirming:
    "The user confirmed this change. It is not known whether it was completed; do not assume it was.",
  confirmed: "The user confirmed this change and it was made.",
  failed: "The user confirmed this change but it could not be made.",
  cancelled: "The user cancelled this proposal. The change was not made.",
};

export function proposalState(
  { status, expiresAt }: { status: StoredStatus; expiresAt: string },
  now: Date,
): { card: CardState; outcome: string | undefined } {
  const expired = new Date(expiresAt) <= now;
  switch (status) {
    case "pending":
      return expired
        ? { card: "expired", outcome: EXPIRED }
        : { card: "pending", outcome: undefined };
    case "confirming":
      return { card: expired ? "unfinished" : "confirming", outcome: OUTCOME.confirming };
    case "confirmed":
      return { card: "done", outcome: OUTCOME.confirmed };
    case "failed":
    case "cancelled":
      return { card: status, outcome: OUTCOME[status] };
  }
}

export const localHref = (href: string | null | undefined) =>
  href?.startsWith("/") && !href.startsWith("//") && !href.startsWith("/\\") ? href : null;
