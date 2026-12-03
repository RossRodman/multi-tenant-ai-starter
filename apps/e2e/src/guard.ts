const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

export function assertLoopback(url: string) {
  if (!LOOPBACK_HOSTS.has(new URL(url).hostname)) {
    throw new Error(
      `Refusing to run: NEXT_PUBLIC_SUPABASE_URL (${url}) is not a local address. ` +
        "The e2e suite creates and deletes users, so it only runs against the local stack.",
    );
  }
}
