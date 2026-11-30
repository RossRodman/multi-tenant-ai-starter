import "server-only";

import { ToolError, defineReadTool, defineWriteTool } from "@repo/ai";
import { z } from "zod";

import type { AgentDomain, AgentScope } from "@/server/ai/domain";

import { authorLabel } from "./format";
import { ticketsHref } from "./paths";
import { ticketFilter, ticketInput, ticketPatch } from "./schemas";
import { createTicket, getTicket, listTickets, updateTicket } from "./tickets";
import type { Ticket } from "./tickets";

const updateInput = z
  .object({ id: z.uuid(), ...ticketPatch.shape })
  .refine((input) => Object.keys(input).length > 1, { error: "Nothing to change" });

const quoted = (title: string) => `“${title}”`;

const statusLabel = (status: Ticket["status"]) => (status === "open" ? "Open" : "Closed");

function describeUpdate(title: string, patch: z.infer<typeof ticketPatch>) {
  const onlyStatus = patch.title === undefined && patch.body === undefined;
  if (onlyStatus && patch.status === "closed") {
    return { summary: `Close ticket ${quoted(title)}`, confirmLabel: "Close ticket" };
  }
  if (onlyStatus && patch.status === "open") {
    return { summary: `Reopen ticket ${quoted(title)}`, confirmLabel: "Reopen ticket" };
  }
  return { summary: `Edit ticket ${quoted(title)}`, confirmLabel: "Save changes" };
}

function patchFields({ title, body, status }: z.infer<typeof ticketPatch>, current?: Ticket) {
  return [
    title === undefined ? null : { label: "Title", value: title },
    body === undefined ? null : { label: "Body", value: body === "" ? "(empty)" : body },
    status === undefined
      ? null
      : {
          label: "Status",
          value: statusLabel(status),
          ...(current ? { from: statusLabel(current.status) } : {}),
        },
  ].filter((field) => field !== null);
}

function ticketTools(scope: AgentScope) {
  const link = (id: string) => ticketsHref(scope.slug, {}, `/${id}`);

  return [
    defineReadTool({
      name: "search_tickets",
      description:
        "Search the organization's support tickets. Returns one page of matches, newest first, without ticket bodies; use get_ticket for the full text.",
      input: z.object({
        q: z.string().optional().describe("Words to search for in titles and bodies"),
        status: z.enum(["open", "closed", "all"]).optional().describe("Defaults to open"),
        page: z.number().int().optional().describe("Page number, starting at 1"),
      }),
      run: async (input) => {
        const result = await listTickets(scope, ticketFilter.parse(input));
        return {
          data: {
            tickets: result.tickets.map((ticket) => ({
              id: ticket.id,
              title: ticket.title,
              status: ticket.status,
              author: ticket.author,
              updatedAt: ticket.updatedAt,
            })),
            total: result.total,
            pageCount: result.pageCount,
          },
          label: `search_tickets · ${scope.organizationName}`,
          rows: result.tickets.map((ticket) => ({
            title: ticket.title,
            detail: `${statusLabel(ticket.status)} · ${authorLabel(ticket.author)}`,
            href: link(ticket.id),
          })),
        };
      },
    }),

    defineReadTool({
      name: "get_ticket",
      description: "Read one ticket by id, including its body.",
      input: z.object({ id: z.string() }),
      run: async ({ id }) => {
        const ticket = await getTicket(scope, id);
        return ticket ? { data: ticket, label: "Read a ticket" } : new ToolError("not_found");
      },
    }),

    defineWriteTool({
      name: "create_ticket",
      description: "Propose a new ticket. Nothing is created until the user confirms the proposal.",
      input: ticketInput,
      propose: ({ title, body }) =>
        Promise.resolve({
          summary: `Create ticket ${quoted(title)}`,
          fields: patchFields({ title, body }),
          confirmLabel: "Create ticket",
        }),
      apply: async (input) => {
        const created = await createTicket(scope, input);
        return created.ok ? { href: link(created.id) } : new ToolError("failed");
      },
    }),

    defineWriteTool({
      name: "update_ticket",
      description:
        "Propose a change to a ticket: edit the title or body, close it (status closed) or reopen it (status open). Nothing changes until the user confirms the proposal.",
      input: updateInput,
      propose: async ({ id, ...patch }) => {
        const ticket = await getTicket(scope, id);
        if (!ticket) return new ToolError("not_found");
        if (!ticket.canManage) return new ToolError("not_permitted");
        return { ...describeUpdate(ticket.title, patch), fields: patchFields(patch, ticket) };
      },
      apply: async ({ id, ...patch }) => {
        const updated = await updateTicket(scope, id, patch);
        if (updated.ok) return { href: link(id) };
        return new ToolError(updated.error === "not_found" ? "not_found" : "failed");
      },
    }),
  ];
}

export const demoAgent: AgentDomain = {
  tools: ticketTools,
  prompt: `This is a support-ticket app. You answer questions about the organization's tickets and propose changes to them: create_ticket and update_ticket (edit, close, reopen). There is no delete. Never invent ticket ids; search or read first.`,
  copy: {
    starters: ["Find tickets about billing", "Show my open tickets", "Create a ticket"],
    placeholder: "Ask anything about your organization",
    emptyState: "How can I help with your tickets?",
    linkLabel: "View ticket",
    confirmErrors: {
      not_found: "That ticket no longer exists.",
      not_permitted: "You can no longer change that ticket.",
    },
  },
};
