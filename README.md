# Tenantry

> **A multi-tenant SaaS starter:** Next.js, Supabase with row-level security per organization, Stripe subscriptions and a Claude agent that works inside the tenant boundary. Isolation tests sign in as real users.

![Next.js](https://img.shields.io/badge/Next.js-16-000000?logo=nextdotjs&logoColor=white) ![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white) ![Supabase](https://img.shields.io/badge/Supabase-RLS-3ECF8E?logo=supabase&logoColor=white) ![Stripe](https://img.shields.io/badge/Stripe-subscriptions-635BFF?logo=stripe&logoColor=white) ![LLM](https://img.shields.io/badge/LLM-Claude-D97757?logo=claude&logoColor=white) ![Vitest](https://img.shields.io/badge/Vitest-RLS_tests-6E9F18?logo=vitest&logoColor=white) ![Playwright](https://img.shields.io/badge/Playwright-e2e-2EAD33?logo=playwright&logoColor=white)

## The idea

Every multi-tenant product needs the same base before the first feature: organizations, roles, invitations, per-plan limits, billing, and proof that tenant A cannot read tenant B. Tenantry, in the `multi-tenant-ai-starter` repository, is that base, with a small demo domain (tickets) to replace with your own.

| Role   | What it can do                                                                                            |
| ------ | --------------------------------------------------------------------------------------------------------- |
| Owner  | Everything: manage all members, change the plan and payment details, transfer or delete the organization. |
| Admin  | Manage admins and members, send and revoke invitations, edit organization settings. Cannot touch owners.  |
| Member | See the organization's tickets, create tickets, edit their own and use the assistant.                     |

## Screenshots

|                                                                              |                                                                            |
| ---------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| ![Create organization](docs/screenshots/create-organization.png)             | ![Organizations](docs/screenshots/organizations.png)                       |
| **Create organization**: name and workspace URL, then an optional team step. | **Organizations**: pick one, accept an invitation or create a new one.     |
| ![Invitation](docs/screenshots/invitation.png)                               | ![Members](docs/screenshots/members.png)                                   |
| **Invitation**: the invitee joins with the email the invitation was sent to. | **Members**: roles, invitations and the seat limit of the plan.            |
| ![Settings](docs/screenshots/settings.png)                                   | ![Billing](docs/screenshots/billing.png)                                   |
| **Settings**: organization profile, ownership transfer and deletion.         | **Billing**: plan, seats, payment method and invoices, synced from Stripe. |
| ![Checkout](docs/screenshots/checkout.png)                                   | ![Assistant](docs/screenshots/assistant.png)                               |
| **Checkout**: Stripe's hosted page, opened from the plan cards.              | **Assistant**: proposes a change and waits for the member to confirm it.   |

## Tech stack

|                  |                                                                                                  |
| ---------------- | ------------------------------------------------------------------------------------------------ |
| **App**          | Next.js 16 (App Router, Server Actions), React 19, TypeScript (strict), Tailwind CSS 4, Radix UI |
| **Database**     | Supabase Postgres with row-level security, SQL migrations, no ORM                                |
| **Auth**         | Supabase Auth on the server (password, magic link, Google), `HttpOnly` session cookies           |
| **Integrations** | Stripe (Checkout, Customer Portal, webhooks), Anthropic Claude, SMTP (Nodemailer)                |
| **Validation**   | zod                                                                                              |
| **Tests**        | Vitest with real signed-in users, Playwright against the production build                        |
| **Quality**      | ESLint (strictTypeChecked), Prettier, GitHub Actions                                             |
| **Delivery**     | Yarn 4 workspaces, Turborepo, Docker                                                             |

## Quick start

Prerequisites: Node.js 24 (see `.nvmrc`), Corepack (bundled with Node.js, provides Yarn 4) and Docker.

```bash
nvm use
corepack enable
yarn install
yarn db:start
```

`yarn db:start` starts the local Supabase stack in Docker and applies the migrations. The first run pulls the images.

Create `.env` from the template and replace its Supabase lines with the values the stack prints:

```bash
cp .env.example .env
yarn db:env
```

`yarn db:env` prints `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`, `SUPABASE_DB_URL` and `MAILPIT_URL`. Do not redirect its output over an existing `.env`.

Start the app and sign up:

```bash
yarn dev
```

1. Open http://localhost:3000 and create an account.
2. Open Mailpit at http://127.0.0.1:54324, where the local stack catches all auth email, and follow the confirmation link.
3. Press Continue on the confirmation page. You are signed in and can create your first organization.

Billing and the assistant need their own keys, described below. The app runs without them.

The local stack uses public default credentials and listens on all network interfaces, so keep the OS firewall on when working on untrusted networks.

### Run with Docker

```bash
yarn docker:up
```

The container reads `.env`, where `127.0.0.1` points at the container itself. To use the local Supabase stack from Docker, set `NEXT_PUBLIC_SUPABASE_URL` to a host address the container can reach, such as `http://host.docker.internal:54321` on Docker Desktop.

## How it works

```mermaid
flowchart LR
  Browser -->|forms and pages| App
  Browser -->|Checkout, Portal| Stripe
  subgraph Next["Next.js server"]
    App["Server Components, Actions"]
    Agent["Assistant tool loop"]
    Billing["Billing flows"]
    Hook["/api/stripe/webhook"]
    App --> Agent
    App --> Billing
  end
  App -->|user's JWT, RLS applies| DB[("Supabase<br/>Postgres and Auth")]
  Agent -->|tools with the user's JWT| DB
  Agent -->|messages| Claude
  Billing -->|Checkout and Portal sessions| Stripe
  Billing -->|service role| DB
  Stripe -->|signed webhook| Hook
  Hook -->|service role| DB
```

1. **Tenancy.** Every table in the Data API has row-level security. The app talks to Supabase with the signed-in user's JWT, so the database decides what a request can see. The service role is used only by the Stripe webhook and a few server-side billing calls.
2. **Auth.** There is no Supabase client in the browser. Sign-in, data reads and writes run on the server, and the session lives in `HttpOnly` cookies. Email links are verified on POST only, so link scanners cannot consume them.
3. **Billing.** Stripe is the source of truth. The webhook re-reads each subscription from Stripe and mirrors it into `public.subscriptions`, which only the service role can write.
4. **Limits.** Seat limits are enforced by database triggers that lock the organization row, so they hold through the Data API and under concurrent requests. AI messages are reserved in the database before the model is called.
5. **Agent.** Tools run with the user's JWT over a scope the server resolved, so model input never carries an organization id. Ticket text reaches the model as untrusted data, and write tools only produce proposals that take effect after the member confirms them.
6. **Packages** are framework-agnostic: no `next/*` and no `server-only` imports, enforced by ESLint.

```
apps/
  web/            Next.js app (UI in src/app, backend code in src/server, demo module in src/demo)
  e2e/            Playwright flows and the screenshot script
packages/
  config/         Shared TypeScript and ESLint configuration
  ai/             Tool-use loop, tool definitions and signed proposals
  billing/        Plans config, Stripe sync, Checkout, Customer Portal and webhook handling
  db/             Typed Supabase client factories and generated database types
supabase/         Local stack configuration, SQL migrations and auth email templates
```

## Domain model

- **Organization**: the tenant. A name and a URL slug, both validated in the database.
- **Membership**: a user's role in an organization (owner, admin or member). An organization always keeps at least one owner.
- **Invitation**: bound to an email address, valid for 7 days, accepted only by a confirmed account with that email.
- **Subscription**: one row per organization, written by the webhook. An organization without a paying subscription is on Free.
- **Ticket**: the demo domain. Readable by the members of its organization, with the author and organization set by the database.
- **Conversation, message and proposal**: the assistant's history, readable only by its author while they are a member.

## Configuration

Set variables in `.env` at the repository root. The values below are the local ones from `.env.example`; `yarn db:env` prints the two Supabase keys.

| Variable                               | Value                                                     | Description                                                                                                        |
| -------------------------------------- | --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `NEXT_PUBLIC_APP_URL`                  | `http://localhost:3000`                                   | Required. Public URL of the app. Billing return URLs and the cookie `Secure` flag follow it.                       |
| `NEXT_PUBLIC_SUPABASE_URL`             | `http://127.0.0.1:54321`                                  | Required. Supabase API URL.                                                                                        |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | from `yarn db:env`                                        | Required. Supabase publishable key. Secret keys are rejected here.                                                 |
| `SUPABASE_SECRET_KEY`                  | from `yarn db:env`                                        | Required in production. Service-role key. Never give it a `NEXT_PUBLIC_` prefix.                                   |
| `SUPABASE_DB_URL`                      | `postgresql://postgres:postgres@127.0.0.1:54322/postgres` | Tests only. Direct database connection.                                                                            |
| `MAILPIT_URL`                          | `http://127.0.0.1:54324`                                  | Tests only, defaults to the same value. Mailpit API.                                                               |
| `SMTP_URL`                             | `smtp://127.0.0.1:54325`                                  | Required in production, defaults to local Mailpit otherwise. SMTP server for invitation emails.                    |
| `MAIL_FROM`                            | `Tenantry <no-reply@localhost>`                           | Required in production, defaults to the same value otherwise. Sender of invitation emails.                         |
| `AUTH_GOOGLE_ENABLED`                  | `false`                                                   | Optional, defaults to `false`. `true` shows the Google button; needs the provider set up in Supabase.              |
| `TRUSTED_PROXY_HOPS`                   | `1`                                                       | Optional, defaults to `1`. Number of proxies in front of the app, for the client address used by the rate limiter. |
| `STRIPE_SECRET_KEY`                    | empty                                                     | Required in production. Stripe secret key. A live key is rejected outside production.                              |
| `STRIPE_WEBHOOK_SECRET`                | empty                                                     | Required in production. Signing secret of the webhook endpoint, or the one `stripe listen` prints.                 |
| `ANTHROPIC_API_KEY`                    | empty                                                     | Optional. Enables the assistant.                                                                                   |
| `ANTHROPIC_MODEL`                      | `claude-opus-5-5`                                         | Optional, defaults to `claude-opus-5-5`. Model for the assistant.                                                  |

A public `NEXT_PUBLIC_APP_URL` with a local Supabase URL or the CLI demo key is rejected at startup.

## Scripts

| Command                | Description                                                          |
| ---------------------- | -------------------------------------------------------------------- |
| `yarn dev`             | Start the development server                                         |
| `yarn build`           | Build all workspaces                                                 |
| `yarn lint`            | Lint all workspaces, warnings fail                                   |
| `yarn typecheck`       | Type-check all workspaces                                            |
| `yarn test`            | Run the Vitest suites (needs the local stack)                        |
| `yarn e2e`             | Run the Playwright flows against the production build                |
| `yarn e2e:screenshots` | Regenerate the screenshots in `docs/screenshots`                     |
| `yarn format`          | Format the codebase with Prettier                                    |
| `yarn format:check`    | Check formatting                                                     |
| `yarn docker:up`       | Build and run the app in Docker                                      |
| `yarn stripe:seed`     | Create Stripe products and prices                                    |
| `yarn db:start`        | Start the local stack and apply migrations                           |
| `yarn db:stop`         | Stop the local stack                                                 |
| `yarn db:reset`        | Recreate the local database from the migrations                      |
| `yarn db:env`          | Print the local Supabase values as `.env` lines                      |
| `yarn db:types`        | Regenerate `packages/db/src/database.types.ts` from the local schema |
| `yarn db:push`         | Apply migrations to the linked hosted project (`--remote`)           |

The schema lives in SQL migrations under `supabase/migrations`. Run `yarn db:types` after every migration and commit the result. CI fails when the committed types differ from the generated ones.

## Tests

The tests read `.env` too. `SUPABASE_DB_URL` and `MAILPIT_URL`, which `yarn db:env` prints for the local stack, are used only by them.

There are two layers.

**Vitest** (`yarn test`) holds almost everything: row-level security, roles, invitations, seat limits, billing, webhooks and the assistant. Isolation tests sign in as real users against the local stack and also call the Data API directly with the publishable key, so a policy mistake shows up as a leak and not as a mocked result. The assistant tests use a scripted model and need no API key.

**Playwright** (`yarn e2e`) covers three flows that only a browser proves:

1. Sign-up: register, open the confirmation link from Mailpit, create an organization.
2. Tenant isolation: a member of one organization opens another organization by slug and gets the same page as for an unknown slug, with none of its data.
3. Payment: start Checkout and reach Stripe, subscribe through the Stripe API with the `pm_card_visa` test card, deliver a signed webhook and see the Pro plan and its larger seat limit.

The suite is small on purpose. Browser tests are slow and need a production build, so they stay out of `yarn test` and run as their own CI job, and anything that can be checked faster at a lower layer is. Each test creates its own users and organizations with unique names and removes them afterwards, so tests share no state and never need `yarn db:reset`.

```bash
yarn workspace @repo/e2e playwright install chromium
yarn workspace @repo/web build
yarn e2e
```

`yarn e2e` starts the production build itself, or reuses a server already running on port 3000, and reads `.env`. It refuses to run when `NEXT_PUBLIC_SUPABASE_URL` is not a local address, because it creates and deletes users. The payment flow runs only when `STRIPE_SECRET_KEY` is a test key and `yarn stripe:seed` has been run on that account; otherwise it is skipped with a message. A reused server must use the `STRIPE_WEBHOOK_SECRET` from `.env`.

`yarn e2e:screenshots` seeds the organization "Acme Labs" with sample tickets and members and rewrites `docs/screenshots`. The billing screenshot needs a test `STRIPE_SECRET_KEY` and is skipped without one.

### Continuous integration

- **Lint, typecheck and build**: formatting, ESLint, TypeScript and a production build
- **Database**: starts the local Supabase stack, lints the schema, checks the generated types are current and runs the Vitest suites
- **End-to-end**: builds the app against the local stack and runs the Playwright flows; the payment flow runs when the repository has a `STRIPE_SECRET_KEY` secret with a test key. On failure the Playwright report is kept for 7 days
- **Docker image**: builds the production image
- **Dependency audit**: fails on known high or critical vulnerabilities

## Billing

The starter ships with three sample plans:

| Plan | Price                    | Members   | AI messages per month |
| ---- | ------------------------ | --------- | --------------------- |
| Free | $0                       | 3         | 50                    |
| Pro  | $19 / month, $190 / year | 10        | 1,000                 |
| Team | $49 / month, $490 / year | Unlimited | 5,000                 |

Stripe is the source of truth: the webhook mirrors each subscription into `public.subscriptions`, and an organization without a paying subscription is on Free. The limits are enforced on the server and in the database, never only in the UI.

To change the plans, edit `packages/billing/src/plans.ts`:

- **Prices.** Change the amount and run `yarn stripe:seed` again. It creates a new Stripe price and moves the lookup key to it; existing subscribers keep their old price until you migrate them in Stripe.
- **Limits.** Change the seats or AI messages and add a migration that updates `private.plans` to the same values. The database enforces the limits from that table, and a test fails when it differs from the config.

1. Put a test-mode key in `.env` as `STRIPE_SECRET_KEY`, and the service key of the local stack as `SUPABASE_SECRET_KEY` (`yarn db:env` prints it).
2. Run `yarn stripe:seed`. It creates the products, the four prices (found later by their lookup keys) and the Customer Portal configuration, and can be run again safely. A live key is refused unless you pass `--live`.
3. Forward events to the app and copy the signing secret it prints into `STRIPE_WEBHOOK_SECRET`:

```bash
stripe listen --forward-to localhost:3000/api/stripe/webhook
```

On a hosted deployment, add an endpoint for `https://<your domain>/api/stripe/webhook` in the Stripe Dashboard with the events `checkout.session.completed` and `customer.subscription.created`, `updated`, `deleted`, `paused` and `resumed`, and use its signing secret.

Each payment produces a Stripe invoice that owners and admins can download as a PDF from the billing page; a [sample invoice](docs/invoice-example.pdf) from a test-mode payment is included.

Without the three variables the app runs, the billing page says "Billing is not configured" and the webhook answers 503. In production they are required.

Stripe Tax is off. To charge tax, enable it in the Dashboard, set the products' tax code, and add `automatic_tax: { enabled: true }` and `customer_update: { address: "auto" }` to the Checkout session in `packages/billing/src/checkout.ts`.

## Assistant

Every member can ask the assistant about the organization's tickets and have it propose changes. It runs with the member's own session, so it sees what the member sees, and it never changes anything by itself: a proposal takes effect when the member confirms it. Conversations are stored and only their author can see them; the author can delete them. Each message counts against the plan's monthly AI limit.

1. Put an Anthropic API key in `.env` as `ANTHROPIC_API_KEY`.
2. Optionally set `ANTHROPIC_MODEL` (default `claude-opus-5-5`).

Without a key the app runs and the assistant page says it isn't configured.

## Hosted Supabase

1. Create a project in the Supabase dashboard.
2. Log in and link it: `yarn supabase login`, then `yarn supabase link --project-ref <ref>`.
3. Apply the migrations: `yarn db:push`.
4. Put the project URL and publishable key (Project Settings > API) in `.env`. The secret key goes in `SUPABASE_SECRET_KEY` and must never get a `NEXT_PUBLIC_` prefix.

The `Push migrations` workflow does the same from GitHub Actions and runs on manual dispatch only. Create a GitHub environment named `hosted` with the secrets `SUPABASE_ACCESS_TOKEN`, `SUPABASE_DB_PASSWORD` and `SUPABASE_PROJECT_ID`; the workflow fails with a list of any that are missing.

Set Deployment branches of the `hosted` environment to `main` and `dev`. That is the actual control: `workflow_dispatch` runs the workflow file from the chosen branch, so the branch check in the workflow can be edited away on any branch, while an environment branch rule withholds the secrets. The workflow also refuses any other branch. Local `yarn db:push` pushes the migrations of the current checkout, so run it only from an up-to-date `main` or `dev`.

### Hosted auth

`yarn db:push` applies migrations only. The auth settings of a hosted project are set in the dashboard (Authentication) and must match what the app expects:

1. **Site URL and redirect URLs.** Set Site URL to `NEXT_PUBLIC_APP_URL` and add `<app url>/auth/callback` to the redirect URLs.
2. **SMTP.** Configure a custom SMTP provider. The built-in sender is limited to a few emails per hour and only to team members.
3. **Email templates.** Copy `supabase/templates/confirmation.html`, `magic_link.html` and `recovery.html` into the Confirm signup, Magic link and Reset password templates. The default templates link to Supabase's own verify endpoint, which email link scanners can consume; the custom ones link to `/auth/confirm`, which verifies the token only on a POST.
4. **Confirm email.** Turn on Confirm email under the email provider.
5. **Secure password change.** Turn it on, so a password change needs a recent sign-in.
6. **Password length.** Set the minimum to 8 or more.
7. **Google.** Create an OAuth client in Google Cloud with the Supabase callback URL as its redirect URI, enter its client ID and secret under Providers > Google, and set `AUTH_GOOGLE_ENABLED=true`.
8. **Rate limits.** Review Authentication > Rate Limits. Every auth call reaches Supabase from the Next server's address, so its per-IP limits are shared by all users of the deployment. The app adds its own limits per client address and per address and email.
9. **`TRUSTED_PROXY_HOPS`.** The app reads the client address from `x-forwarded-for`, that many entries from the right. Set it to the number of proxies in front of the app. The app's limiter keeps its counters in memory, so a deployment with several instances needs a shared store behind `apps/web/src/server/rate-limit.ts`.

## Demo module

Tickets are a small demo domain so the tenancy rules and the agent have data to work on: every member of an organization sees its tickets, authors edit, close and delete their own, and admins and owners any. Search uses Postgres full-text search with the `english` configuration; for another language, change it in the migration and in `apps/web/src/demo/tickets/tickets.ts`.

The core imports the module in two places only, the navigation and the assistant's contribution (ESLint enforces it), so it can be removed or replaced with your own domain:

1. Delete `apps/web/src/demo/`, `apps/web/src/app/o/[slug]/(demo)/` and `apps/web/test/demo/`.
2. Remove the `demoNavLinks` import and spread from `apps/web/src/app/o/[slug]/nav-links.tsx`.
3. In `apps/web/src/server/ai/tools.ts`, replace the `demoAgent` import with an empty contribution, `{ tools: () => [], prompt: "", copy: {} }`; the assistant then answers without tools and without any ticket wording. Register your own module's tools, prompt rules and chat copy there.
4. Delete `supabase/migrations/20261126120000_demo_tickets.sql` if it was never applied to a hosted project; otherwise add a migration that drops `public.tickets` and `private.touch_ticket()`.
5. Run `yarn db:reset && yarn db:types`.

A replacement module follows the same layout under its own name: a migration with RLS, a folder such as `src/<domain>/` with functions that take the user's client and the organization, routes under `app/o/[slug]/(<domain>)/`, and one entry in the navigation and one contribution to the assistant (tools, prompt rules and chat copy). Point the patterns of the `no-restricted-imports` rule in `apps/web/eslint.config.js` at the new folders, or the core can import from the module unchecked. The e2e screenshot script and the isolation flow use tickets as their sample data, so adjust `apps/e2e` when you replace them.

## Security

- Every table in the Data API has row-level security, and a CI guard fails when one does not. Policies check the organization and the role.
- The browser never talks to Supabase. All reads and writes run on the server with the signed-in user's JWT, so the database decides what a request can see.
- The service role is used only by the Stripe webhook and the billing code, and secret keys are rejected in `NEXT_PUBLIC_*` values.
- Plan limits and roles are enforced in the database or on the server, never only in the UI.
- The assistant's tools run with the user's JWT, treat database content as untrusted, and only propose changes that the member confirms.

[`AUDIT_CHECKLIST.md`](AUDIT_CHECKLIST.md) is the checklist for these areas: each item names the check, the code that does it here and the test that proves it.
