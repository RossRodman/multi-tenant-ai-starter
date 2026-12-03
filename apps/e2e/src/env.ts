import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { z } from "zod";

import { assertLoopback } from "./guard";

const rootEnv = resolve(import.meta.dirname, "../../../.env");
if (existsSync(rootEnv)) process.loadEnvFile(rootEnv);

const schema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.url(),
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: z.string().min(1),
  SUPABASE_SECRET_KEY: z.string().min(1),
  SUPABASE_DB_URL: z.url(),
  MAILPIT_URL: z.url().default("http://127.0.0.1:54324"),
  NEXT_PUBLIC_APP_URL: z.url().default("http://localhost:3000"),
  STRIPE_SECRET_KEY: z
    .string()
    .regex(/^sk_test_\S+$/)
    .optional(),
  STRIPE_WEBHOOK_SECRET: z
    .string()
    .regex(/^whsec_\S+$/)
    .optional(),
});

const parsed = schema.safeParse(
  Object.fromEntries(Object.entries(process.env).filter(([, value]) => value !== "")),
);

if (!parsed.success) {
  throw new Error(
    `Invalid e2e environment (${parsed.error.issues.map((i) => i.path.join(".")).join(", ")}). ` +
      "Start the stack with `yarn db:start` and fill .env as the README describes.",
  );
}

assertLoopback(parsed.data.NEXT_PUBLIC_SUPABASE_URL);

export const env = {
  supabaseUrl: parsed.data.NEXT_PUBLIC_SUPABASE_URL,
  publishableKey: parsed.data.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  secretKey: parsed.data.SUPABASE_SECRET_KEY,
  dbUrl: parsed.data.SUPABASE_DB_URL,
  mailpitUrl: parsed.data.MAILPIT_URL,
  appUrl: parsed.data.NEXT_PUBLIC_APP_URL,
  stripeSecretKey: parsed.data.STRIPE_SECRET_KEY,
  stripeWebhookSecret: parsed.data.STRIPE_WEBHOOK_SECRET ?? "whsec_e2e_local",
};
