export interface ConversationSummary {
  id: string;
  title: string;
  updatedAt: string;
}

export interface ConversationGroup {
  label: "Today" | "Yesterday" | "Last 7 days" | "Older";
  items: { id: string; title: string; time: string }[];
}

const LABELS = ["Today", "Yesterday", "Last 7 days", "Older"] as const;

function dayNumber(date: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat("en", {
    timeZone,
    year: "numeric",
    month: "numeric",
    day: "numeric",
  }).formatToParts(date);
  const part = (type: string) => Number(parts.find((entry) => entry.type === type)?.value);
  return Date.UTC(part("year"), part("month") - 1, part("day")) / 86_400_000;
}

function timeLabel(date: Date, daysAgo: number, timeZone: string) {
  const format = (options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat("en", { timeZone, ...options }).format(date);
  const clock = () => format({ hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  if (daysAgo === 0) return `Today, ${clock()}`;
  if (daysAgo === 1) return `Yesterday, ${clock()}`;
  if (daysAgo < 7) return `${format({ weekday: "short" })}, ${clock()}`;
  return format({ month: "short", day: "numeric" });
}

export function groupConversations(
  conversations: readonly ConversationSummary[],
  now: Date,
  timeZone: string,
): ConversationGroup[] {
  const today = dayNumber(now, timeZone);
  const groups = new Map<ConversationGroup["label"], ConversationGroup["items"]>();

  for (const { id, title, updatedAt } of conversations) {
    const date = new Date(updatedAt);
    const daysAgo = Math.max(0, today - dayNumber(date, timeZone));
    const label = LABELS[daysAgo === 0 ? 0 : daysAgo === 1 ? 1 : daysAgo < 7 ? 2 : 3];
    groups.set(label, [
      ...(groups.get(label) ?? []),
      { id, title, time: timeLabel(date, daysAgo, timeZone) },
    ]);
  }

  return LABELS.flatMap((label) => {
    const items = groups.get(label);
    return items ? [{ label, items }] : [];
  });
}
