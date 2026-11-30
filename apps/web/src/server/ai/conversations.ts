import "server-only";

import { STORED_STATUSES, historyMessageSchema } from "@repo/ai";
import type { HistoryMessage, ProposalField, StoredStatus, ToolRow } from "@repo/ai";
import type { Client, Json } from "@repo/db";
import { z } from "zod";

import type { ConversationSummary } from "@/lib/assistant-conversations";

export type Activity = Record<string, { label: string; rows?: ToolRow[] }>;

export interface StoredMessage {
  message: HistoryMessage;
  activity: Activity | null;
}

export interface StoredProposal {
  id: string;
  toolUseId: string;
  summary: string;
  fields: ProposalField[];
  confirmLabel: string;
  status: StoredStatus;
  href: string | null;
  expiresAt: string;
}

export interface Conversation {
  id: string;
  title: string;
  load(): Promise<{ messages: StoredMessage[]; proposals: StoredProposal[] }>;
  record(
    userMessage: HistoryMessage,
    produced: readonly HistoryMessage[],
    activity: Activity,
  ): Promise<void>;
  discard(): Promise<void>;
}

const MAX_STORED_MESSAGES = 200;
const MAX_LISTED_CONVERSATIONS = 50;
const MAX_STORED_BYTES = 90_000;
const OVERSIZED_RESULT = "The result was too large to keep.";

const activitySchema = z.record(
  z.string(),
  z.object({
    label: z.string(),
    rows: z.array(z.object({ title: z.string(), detail: z.string(), href: z.string() })).optional(),
  }),
);

const fieldsSchema = z.array(
  z.object({ label: z.string(), value: z.string(), from: z.string().optional() }),
);

const statusSchema = z.enum(STORED_STATUSES);

const json = (value: unknown) => value as NonNullable<Json>;

const queryFailed = (what: string, error: unknown): never => {
  throw new Error(`Could not ${what}`, { cause: error });
};

function storable(message: HistoryMessage): HistoryMessage {
  if (
    message.role !== "user" ||
    typeof message.content === "string" ||
    Buffer.byteLength(JSON.stringify(message.content)) <= MAX_STORED_BYTES
  ) {
    return message;
  }
  return {
    ...message,
    content: message.content.map((block) =>
      block.type === "tool_result" ? { ...block, content: OVERSIZED_RESULT } : block,
    ),
  };
}

function activityOf(message: HistoryMessage, activity: Activity): Activity | null {
  if (message.role !== "assistant" || typeof message.content === "string") return null;
  const used = Object.fromEntries(
    message.content.flatMap((block) => {
      const entry = block.type === "tool_use" ? activity[block.id] : undefined;
      return entry && block.type === "tool_use" ? [[block.id, entry]] : [];
    }),
  );
  return Object.keys(used).length > 0 ? used : null;
}

async function loadMessages(client: Client, id: string): Promise<StoredMessage[]> {
  const { data, error } = await client
    .from("conversation_messages")
    .select("role, content, activity")
    .eq("conversation_id", id)
    .order("id", { ascending: false })
    .limit(MAX_STORED_MESSAGES);
  if (error) return queryFailed("load the messages", error);

  return data.toReversed().map((row) => {
    const message = historyMessageSchema.safeParse({ role: row.role, content: row.content });
    const activity = activitySchema.nullable().safeParse(row.activity);
    if (!message.success || !activity.success) {
      throw new Error("A stored message does not match the expected shape");
    }
    return { message: message.data, activity: activity.data };
  });
}

async function loadProposals(client: Client, id: string): Promise<StoredProposal[]> {
  const { data, error } = await client
    .from("assistant_proposals")
    .select("id, tool_use_id, summary, fields, confirm_label, status, href, expires_at")
    .eq("conversation_id", id);
  if (error) return queryFailed("load the proposals", error);

  return data.map((row) => {
    const fields = fieldsSchema.safeParse(row.fields);
    const status = statusSchema.safeParse(row.status);
    if (!fields.success || !status.success) {
      throw new Error("A stored proposal does not match the expected shape");
    }
    return {
      id: row.id,
      toolUseId: row.tool_use_id,
      summary: row.summary,
      fields: fields.data,
      confirmLabel: row.confirm_label,
      status: status.data,
      href: row.href,
      expiresAt: row.expires_at,
    };
  });
}

async function insertMessages(client: Client, id: string, rows: readonly StoredMessage[]) {
  const { error } = await client.from("conversation_messages").insert(
    rows.map(({ message, activity }) => ({
      conversation_id: id,
      role: message.role,
      content: json(message.content),
      activity: activity === null ? null : json(activity),
    })),
  );
  if (error) queryFailed("store the messages", error);
}

async function deleteById(client: Client, id: string) {
  const { error } = await client.from("conversations").delete().eq("id", id);
  if (error) queryFailed("delete the conversation", error);
}

export function conversationsIn(client: Client, organizationId: string) {
  const handle = (id: string, title: string, createdHere: boolean): Conversation => ({
    id,
    title,
    load: async () =>
      createdHere
        ? { messages: [], proposals: [] }
        : Promise.all([loadMessages(client, id), loadProposals(client, id)]).then(
            ([messages, proposals]) => ({ messages, proposals }),
          ),
    async record(userMessage, produced, activity) {
      await insertMessages(client, id, [
        { message: userMessage, activity: null },
        ...produced.map((message) => ({
          message: storable(message),
          activity: activityOf(message, activity),
        })),
      ]);
    },
    discard: async () => {
      if (createdHere) await deleteById(client, id);
    },
  });

  return {
    async list(): Promise<ConversationSummary[]> {
      const { data, error } = await client
        .from("conversations")
        .select("id, title, updated_at")
        .eq("organization_id", organizationId)
        .order("updated_at", { ascending: false })
        .limit(MAX_LISTED_CONVERSATIONS);
      if (error) return queryFailed("list the conversations", error);
      return data.map(({ id, title, updated_at }) => ({ id, title, updatedAt: updated_at }));
    },

    async find(id: string): Promise<Conversation | null> {
      if (!z.uuid().safeParse(id).success) return null;
      const { data, error } = await client
        .from("conversations")
        .select("id, title")
        .eq("id", id)
        .eq("organization_id", organizationId)
        .maybeSingle();
      if (error) return queryFailed("load the conversation", error);
      return data && handle(data.id, data.title, false);
    },

    async create(title: string): Promise<Conversation> {
      const { data, error } = await client
        .from("conversations")
        .insert({ organization_id: organizationId, title })
        .select("id")
        .single();
      if (error) return queryFailed("create the conversation", error);
      return handle(data.id, title, true);
    },

    remove: (id: string) => deleteById(client, id),
  };
}
