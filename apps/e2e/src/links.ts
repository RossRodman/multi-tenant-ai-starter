export function extractLink(body: string, pathPrefix: string): string | null {
  const pattern = new RegExp(`https?://[^\\s"'<>]*?(${pathPrefix}[^\\s"'<>]*)`);
  const match = pattern.exec(body);
  if (!match?.[1]) return null;
  return match[1].replaceAll("&amp;", "&");
}
