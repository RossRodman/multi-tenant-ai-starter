import { env } from "./env";
import { extractLink } from "./links";

interface MailpitMessage {
  ID: string;
}

async function getJson<T>(path: string): Promise<T> {
  const response = await fetch(`${env.mailpitUrl}${path}`);
  if (!response.ok) throw new Error(`Mailpit ${path} answered ${String(response.status)}`);
  return (await response.json()) as T;
}

export async function waitForLink(to: string, pathPrefix: string, timeoutMs = 15_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const { messages } = await getJson<{ messages: MailpitMessage[] }>(
      `/api/v1/search?query=${encodeURIComponent(`to:${to}`)}`,
    );
    for (const { ID } of messages) {
      const message = await getJson<{ Text: string; HTML: string }>(`/api/v1/message/${ID}`);
      const link = extractLink(message.Text, pathPrefix) ?? extractLink(message.HTML, pathPrefix);
      if (link) return link;
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(`No email with a ${pathPrefix} link for ${to} within ${String(timeoutMs)} ms`);
}
