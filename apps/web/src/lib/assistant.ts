export const MAX_MESSAGE_CHARS = 4000;
export const MAX_HISTORY_CHARS = 60_000;
export const TITLE_CHARS = 60;
export const LOW_MESSAGES_NOTICE = 10;

export interface AssistantCopy {
  starters: string[];
  placeholder: string;
  emptyState: string;
  linkLabel: string;
  confirmErrors: { not_found: string; not_permitted: string };
}

export const conversationTitle = (message: string) =>
  Array.from(message.replace(/\s+/g, " ").trim()).slice(0, TITLE_CHARS).join("").trim();
