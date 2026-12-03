import { TicketsIcon } from "@/components/icons/tickets-icon";

export function demoNavLinks(base: string) {
  return [{ href: `${base}/tickets`, label: "Tickets", icon: <TicketsIcon /> }];
}
