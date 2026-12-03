import { Pill } from "@/components/pill";

import type { TicketStatus } from "../schemas";

const TONES: Record<TicketStatus, string> = {
  open: "bg-accent text-accent-foreground",
  closed: "bg-hover text-chip",
};

const statusLabel = (status: TicketStatus) => (status === "open" ? "Open" : "Closed");

export function StatusPill({ status }: { status: TicketStatus }) {
  return <Pill className={TONES[status]}>{statusLabel(status)}</Pill>;
}
