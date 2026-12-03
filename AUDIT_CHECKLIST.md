# Audit checklist

What to check before trusting the code with tenant data: row-level security, keys and secrets, logic that must live on the server, the AI agent and the tests. Each item names the check and shows where this starter does it and which test proves it.

## 1. Row-level security

- [x] Every table exposed through the API has RLS enabled, and a CI guard fails when one does not
      Code: [`supabase/migrations/20261120083100_baseline.sql`](supabase/migrations/20261120083100_baseline.sql) · Test: [`packages/db/test/rls-guard.test.ts`](packages/db/test/rls-guard.test.ts)
- [x] Policies check the organization and the role, not just that the user is signed in
      Code: [`supabase/migrations/20261123120000_organizations.sql`](supabase/migrations/20261123120000_organizations.sql), [`supabase/migrations/20261124100000_roles_invitations.sql`](supabase/migrations/20261124100000_roles_invitations.sql) · Test: [`packages/db/test/tenancy.test.ts`](packages/db/test/tenancy.test.ts), [`packages/db/test/roles.test.ts`](packages/db/test/roles.test.ts), [`apps/web/test/demo/tickets-rls.test.ts`](apps/web/test/demo/tickets-rls.test.ts)
- [x] No policy reads rows with `using (true)`; the one `with check (true)` is organization creation, where a trigger sets the owner from `auth.uid()`
      Code: [`supabase/migrations/20261123120000_organizations.sql`](supabase/migrations/20261123120000_organizations.sql) · Test: [`packages/db/test/tenancy.test.ts`](packages/db/test/tenancy.test.ts)
- [x] An insert with another organization's `organization_id` is rejected, and users cannot change `organization_id` or `role` (column-level grants)
      Code: [`supabase/migrations/20261124100000_roles_invitations.sql`](supabase/migrations/20261124100000_roles_invitations.sql), [`supabase/migrations/20261126120000_demo_tickets.sql`](supabase/migrations/20261126120000_demo_tickets.sql) · Test: [`packages/db/test/roles.test.ts`](packages/db/test/roles.test.ts), [`apps/web/test/demo/tickets-rls.test.ts`](apps/web/test/demo/tickets-rls.test.ts)
- [x] Views use `security_invoker`, public RPCs are invoker wrappers, and `security definer` functions live in `private` with an empty `search_path`
      Code: [`supabase/migrations/20261123120000_organizations.sql`](supabase/migrations/20261123120000_organizations.sql), [`supabase/migrations/20261124100000_roles_invitations.sql`](supabase/migrations/20261124100000_roles_invitations.sql) · Test: [`packages/db/test/rls-guard.test.ts`](packages/db/test/rls-guard.test.ts), [`packages/db/test/tenancy.test.ts`](packages/db/test/tenancy.test.ts), [`packages/db/test/invitations.test.ts`](packages/db/test/invitations.test.ts)
- [x] An organization always keeps an owner, also under concurrent demotions
      Code: [`supabase/migrations/20261124100000_roles_invitations.sql`](supabase/migrations/20261124100000_roles_invitations.sql) · Test: [`packages/db/test/roles.test.ts`](packages/db/test/roles.test.ts)

## 2. Keys and secrets

- [x] No service-role or Stripe secret reaches client code: `server/` modules import `server-only`, and `NEXT_PUBLIC_*` values reject secret keys
      Code: [`apps/web/src/server/`](apps/web/src/server/), [`apps/web/src/server/supabase/service.ts`](apps/web/src/server/supabase/service.ts), [`apps/web/src/server/env.ts`](apps/web/src/server/env.ts) · Test: [`apps/web/test/server-only.test.ts`](apps/web/test/server-only.test.ts), [`apps/web/test/service-role.test.ts`](apps/web/test/service-role.test.ts), [`apps/web/test/env.test.ts`](apps/web/test/env.test.ts)
- [x] Secrets are not committed: `.env` files are git-ignored and `.env.example` holds placeholders only
      Code: [`.gitignore`](.gitignore), [`.env.example`](.env.example) · Test: none, see known limits
- [x] The public anon key can do no more than RLS allows: `anon` has no grants on `public` or `private`
      Code: [`supabase/migrations/20261120083100_baseline.sql`](supabase/migrations/20261120083100_baseline.sql), [`supabase/config.toml`](supabase/config.toml) · Test: [`packages/db/test/default-privileges.test.ts`](packages/db/test/default-privileges.test.ts), [`packages/db/test/private-schema.test.ts`](packages/db/test/private-schema.test.ts), [`packages/db/test/rls-guard.test.ts`](packages/db/test/rls-guard.test.ts)
- [x] Live keys stay out of development: `sk_live_` is rejected outside production, a public app rejects local Supabase URLs, and `yarn stripe:seed` refuses a live key without `--live`
      Code: [`apps/web/src/server/env.ts`](apps/web/src/server/env.ts), [`packages/billing/src/seed-key.ts`](packages/billing/src/seed-key.ts) · Test: [`apps/web/test/env.test.ts`](apps/web/test/env.test.ts), [`packages/billing/test/seed-key.test.ts`](packages/billing/test/seed-key.test.ts)

## 3. Logic on the server, not in the front end

- [x] Roles are enforced by RLS and database constraints, not by hidden buttons
      Code: [`supabase/migrations/20261124100000_roles_invitations.sql`](supabase/migrations/20261124100000_roles_invitations.sql) · Test: [`packages/db/test/roles.test.ts`](packages/db/test/roles.test.ts)
- [x] Owner-only actions (Checkout, Customer Portal) re-read the role with the user's JWT before any Stripe call
      Code: [`apps/web/src/app/o/[slug]/billing/actions.ts`](apps/web/src/app/o/[slug]/billing/actions.ts) · Test: [`apps/web/test/actions-billing.test.ts`](apps/web/test/actions-billing.test.ts)
- [x] The seat limit is enforced by triggers, so it holds through the Data API and under concurrent inserts
      Code: [`supabase/migrations/20261125100000_billing.sql`](supabase/migrations/20261125100000_billing.sql) · Test: [`packages/db/test/billing.test.ts`](packages/db/test/billing.test.ts)
- [x] AI message limits are reserved atomically in the database before the model call
      Code: [`supabase/migrations/20261127090000_ai_usage.sql`](supabase/migrations/20261127090000_ai_usage.sql) · Test: [`packages/db/test/ai-usage.test.ts`](packages/db/test/ai-usage.test.ts), [`packages/billing/test/plans.test.ts`](packages/billing/test/plans.test.ts)
- [x] Prices, plans and the organization never come from the browser: plans live in one config checked against `private.plans`, and the organization comes from the membership or the stored billing customer
      Code: [`packages/billing/src/plans.ts`](packages/billing/src/plans.ts), [`apps/web/src/app/o/[slug]/billing/actions.ts`](apps/web/src/app/o/[slug]/billing/actions.ts), [`packages/billing/src/sync.ts`](packages/billing/src/sync.ts) · Test: [`packages/billing/test/plans.test.ts`](packages/billing/test/plans.test.ts), [`apps/web/test/actions-billing.test.ts`](apps/web/test/actions-billing.test.ts), [`packages/billing/test/webhook.test.ts`](packages/billing/test/webhook.test.ts)
- [x] Subscription state comes from a signed webhook that re-reads Stripe, never from the checkout redirect; `subscriptions` is writable only by the service role
      Code: [`packages/billing/src/webhook.ts`](packages/billing/src/webhook.ts), [`packages/billing/src/sync.ts`](packages/billing/src/sync.ts), [`apps/web/src/server/billing/flows.ts`](apps/web/src/server/billing/flows.ts), [`supabase/migrations/20261125100000_billing.sql`](supabase/migrations/20261125100000_billing.sql) · Test: [`packages/billing/test/webhook.test.ts`](packages/billing/test/webhook.test.ts), [`apps/web/test/stripe-webhook.test.ts`](apps/web/test/stripe-webhook.test.ts), [`apps/web/test/billing-flows.test.ts`](apps/web/test/billing-flows.test.ts), [`packages/db/test/billing.test.ts`](packages/db/test/billing.test.ts)
- [x] Payment paths guard against double charges with idempotency keys and by expiring open sessions
      Code: [`packages/billing/src/checkout.ts`](packages/billing/src/checkout.ts), [`supabase/migrations/20261125100000_billing.sql`](supabase/migrations/20261125100000_billing.sql) · Test: [`packages/billing/test/checkout.test.ts`](packages/billing/test/checkout.test.ts), [`packages/db/test/billing.test.ts`](packages/db/test/billing.test.ts)
- [x] Server Actions validate every input with zod, and the database constrains the same columns
      Code: [`apps/web/src/app/app/actions.ts`](apps/web/src/app/app/actions.ts), [`apps/web/src/app/o/[slug]/actions.ts`](apps/web/src/app/o/[slug]/actions.ts) · Test: [`apps/web/test/actions-organizations.test.ts`](apps/web/test/actions-organizations.test.ts), [`apps/web/test/actions-invitations.test.ts`](apps/web/test/actions-invitations.test.ts)
- [x] Sessions use `HttpOnly` cookies, redirects are same-origin paths, and sign-in does not reveal whether an email exists
      Code: [`apps/web/src/server/supabase/cookies.ts`](apps/web/src/server/supabase/cookies.ts), [`apps/web/src/server/auth/safe-next.ts`](apps/web/src/server/auth/safe-next.ts), [`apps/web/src/server/auth/flows.ts`](apps/web/src/server/auth/flows.ts) · Test: [`apps/web/test/cookies.test.ts`](apps/web/test/cookies.test.ts), [`apps/web/test/safe-next.test.ts`](apps/web/test/safe-next.test.ts), [`apps/web/test/auth-flows.test.ts`](apps/web/test/auth-flows.test.ts)
- [x] Email links are verified on POST only, and auth endpoints are rate limited before any Supabase call
      Code: [`apps/web/src/app/auth/confirm/page.tsx`](apps/web/src/app/auth/confirm/page.tsx), [`apps/web/src/server/rate-limit.ts`](apps/web/src/server/rate-limit.ts), [`apps/web/src/app/(auth)/actions.ts`](<apps/web/src/app/(auth)/actions.ts>) · Test: [`apps/web/test/auth-flows.test.ts`](apps/web/test/auth-flows.test.ts), [`apps/web/test/rate-limit.test.ts`](apps/web/test/rate-limit.test.ts), [`apps/web/test/actions-rate-limit.test.ts`](apps/web/test/actions-rate-limit.test.ts)
- [x] Invitations are bound to an email, users cannot set who invited or when it expires, and member emails go only to members
      Code: [`supabase/migrations/20261124100000_roles_invitations.sql`](supabase/migrations/20261124100000_roles_invitations.sql) · Test: [`packages/db/test/invitations.test.ts`](packages/db/test/invitations.test.ts)

## 4. AI agent

- [x] Agent tools run with the user's JWT over a server-resolved scope, so one tenant's assistant finds nothing of another's
      Code: [`apps/web/src/demo/tickets/agent.ts`](apps/web/src/demo/tickets/agent.ts), [`apps/web/src/server/ai/tools.ts`](apps/web/src/server/ai/tools.ts) · Test: [`apps/web/test/demo/agent.test.ts`](apps/web/test/demo/agent.test.ts)
- [x] A write tool never runs during a turn; it yields a proposal that the user confirms once, with its checks repeated
      Code: [`packages/ai/src/loop.ts`](packages/ai/src/loop.ts), [`packages/ai/src/proposals.ts`](packages/ai/src/proposals.ts), [`supabase/migrations/20261127093000_conversations.sql`](supabase/migrations/20261127093000_conversations.sql) · Test: [`packages/ai/test/loop.test.ts`](packages/ai/test/loop.test.ts), [`packages/ai/test/proposals.test.ts`](packages/ai/test/proposals.test.ts), [`packages/db/test/conversations.test.ts`](packages/db/test/conversations.test.ts)
- [x] Database content is untrusted: ticket text reaches the model in an `untrusted_data` envelope, and model output renders as plain text
      Code: [`packages/ai/src/untrusted.ts`](packages/ai/src/untrusted.ts), [`apps/web/src/app/o/[slug]/assistant/transcript.tsx`](apps/web/src/app/o/[slug]/assistant/transcript.tsx) · Test: [`apps/web/test/demo/agent.test.ts`](apps/web/test/demo/agent.test.ts), [`apps/web/test/ai/transcript.test.ts`](apps/web/test/ai/transcript.test.ts)
- [x] Conversations are visible only to their author, and the chat endpoint gives foreign and missing organizations the same 404
      Code: [`supabase/migrations/20261127093000_conversations.sql`](supabase/migrations/20261127093000_conversations.sql), [`apps/web/src/app/o/[slug]/assistant/chat/route.ts`](apps/web/src/app/o/[slug]/assistant/chat/route.ts) · Test: [`packages/db/test/conversations.test.ts`](packages/db/test/conversations.test.ts), [`apps/web/test/ai/chat-route.test.ts`](apps/web/test/ai/chat-route.test.ts)

## 5. Tests

- [x] Tenant A cannot see the data of tenant B, at the database level and in a real browser
      Test: [`packages/db/test/tenancy.test.ts`](packages/db/test/tenancy.test.ts), [`apps/web/test/demo/tickets-rls.test.ts`](apps/web/test/demo/tickets-rls.test.ts), [`apps/e2e/flows/tenant-isolation.spec.ts`](apps/e2e/flows/tenant-isolation.spec.ts)
- [x] An end-to-end payment test runs Checkout and the signed webhook; it needs a Stripe test key, and in CI runs only when the repository has one
      Test: [`apps/e2e/flows/payment.spec.ts`](apps/e2e/flows/payment.spec.ts)
- [x] The tests fail when protection is weakened: the RLS guard has a self-test for each kind of violation
      Test: [`packages/db/test/rls-guard.test.ts`](packages/db/test/rls-guard.test.ts), [`packages/db/test/roles.test.ts`](packages/db/test/roles.test.ts)
- [x] CI runs lint, typecheck, build, database tests, end-to-end tests, the Docker build and a dependency audit
      Test: [`.github/workflows/ci.yml`](.github/workflows/ci.yml)

## Known limits

- Invitations belong to the organization: removing or demoting the member who sent one does not revoke it, and it stays acceptable for 7 days. Owners and admins can revoke it from the members page.
- The recovery check is an app-level marker cookie, because GoTrue gives recovery, magic link and sign-up sessions the same `amr`. Supabase still accepts `updateUser({ password })` from any email-link session, so a stolen magic-link session could change the password by calling Supabase directly; the app's own routes do not allow it.
- Rate limits are in memory and per instance. The client address is read `TRUSTED_PROXY_HOPS` entries from the right of `x-forwarded-for`.
- Default privileges cover only objects created by `postgres`. Objects created by another role, for example `supabase_admin` through Studio, are not covered.
- The baseline revokes `execute` from `PUBLIC` on functions `postgres` creates. A function that policies call, including one in `private`, needs an explicit `grant execute` for `authenticated`.
- A member can insert rows into their own conversations through the Data API. Rows have size caps and there is no per-user quota.
- A member can use up the organization's monthly AI messages through the Data API, bypassing the chat rate limit. It costs only the organization's own quota.
- Two Checkouts paid at the same moment can still produce two subscriptions.
- Anonymous sign-ins stay disabled by configuration only; there is no test, so check `supabase/config.toml` when the auth settings change.
- There is no secret scanner in CI. Required status checks before merge are a branch-protection setting on GitHub, not part of the repository.
