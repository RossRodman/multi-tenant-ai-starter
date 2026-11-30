# multi-tenant-ai-starter

A multi-tenant SaaS starter built with Next.js, Supabase and Stripe, with a Claude-powered agent that respects tenant boundaries.

## Project structure

```
apps/
  web/            Next.js application (UI in src/app, backend code in src/server, demo module in src/demo)
packages/
  config/         Shared TypeScript and ESLint configuration
  ai/             Tool-use loop, tool definitions, signed proposals and a scripted model for tests
  billing/        Plans config, Stripe sync, Checkout, Customer Portal and webhook handling
  db/             Typed Supabase client factories and generated database types
supabase/         Local stack configuration and SQL migrations
```

## Getting started

### Prerequisites

- Node.js 24 (see `.nvmrc`)
- Corepack, bundled with Node.js, to provide Yarn 4
- Docker, for the container image and the local Supabase stack

### Setup

```bash
nvm use
corepack enable
yarn install
cp .env.example .env
yarn dev
```

### Run with Docker

```bash
yarn docker:up
```

The container reads `.env`, where `127.0.0.1` points at the container itself. To use the local Supabase stack from Docker, set `NEXT_PUBLIC_SUPABASE_URL` to a host address the container can reach, such as `http://host.docker.internal:54321` on Docker Desktop.

## Database

The schema lives in SQL migrations under `supabase/migrations`. Development, tests and CI run against a local Supabase stack in Docker; no hosted project is needed.

```bash
yarn db:start
yarn db:env
```

Run `cp .env.example .env`, then replace the Supabase lines in `.env` with the output of `yarn db:env`. The database tests read the same values. Do not redirect the output over an existing `.env`.

The local stack uses public default credentials and listens on all network interfaces, so keep the OS firewall on when working on untrusted networks.

| Command         | Description                                                               |
| --------------- | ------------------------------------------------------------------------- |
| `yarn db:start` | Start the local stack and apply migrations                                |
| `yarn db:stop`  | Stop the local stack                                                      |
| `yarn db:reset` | Recreate the local database from the migrations                           |
| `yarn db:env`   | Print the local Supabase values (URL, keys, database URL) as `.env` lines |
| `yarn db:types` | Regenerate `packages/db/src/database.types.ts` from the local schema      |
| `yarn db:push`  | Apply migrations to the linked hosted project (`--remote`)                |

Run `yarn db:types` after every migration and commit the result. CI fails when the committed types differ from the generated ones.

Local auth emails are caught by Mailpit at http://127.0.0.1:54324. The web app and the tests read `MAILPIT_URL` and the Supabase values from `.env`.

### Hosted Supabase

1. Create a project in the Supabase dashboard.
2. Log in and link it: `yarn supabase login`, then `yarn supabase link --project-ref <ref>`.
3. Apply the migrations: `yarn db:push`.
4. Put the project URL and publishable key (Project Settings > API) in `.env`. The secret key goes in `SUPABASE_SECRET_KEY` and must never get a `NEXT_PUBLIC_` prefix.

The `Push migrations` workflow does the same from GitHub Actions and runs on manual dispatch only. Create a GitHub environment named `hosted` with the secrets `SUPABASE_ACCESS_TOKEN`, `SUPABASE_DB_PASSWORD` and `SUPABASE_PROJECT_ID`; the workflow fails with a list of any that are missing.

Set Deployment branches of the `hosted` environment to `main` and `dev`. That is the actual control: `workflow_dispatch` runs the workflow file from the chosen branch, so the branch check in the workflow can be edited away on any branch, while an environment branch rule withholds the secrets. The workflow also refuses any other branch. Local `yarn db:push` pushes the migrations of the current checkout, so run it only from an up-to-date `main` or `dev`.

## Billing

Plans, prices and limits live in `packages/billing/src/plans.ts`. Stripe is the source of truth: the webhook mirrors each subscription into `public.subscriptions`, and an organization without a paying subscription is on Free.

1. Put a test-mode key in `.env` as `STRIPE_SECRET_KEY`, and the service key of the local stack as `SUPABASE_SECRET_KEY` (`yarn db:env` prints it).
2. Run `yarn stripe:seed`. It creates the products, the four prices (found later by their lookup keys) and the Customer Portal configuration, and can be run again safely. A live key is refused unless you pass `--live`.
3. Forward events to the app and copy the signing secret it prints into `STRIPE_WEBHOOK_SECRET`:

```bash
stripe listen --forward-to localhost:3000/api/stripe/webhook
```

On a hosted deployment, add an endpoint for `https://<your domain>/api/stripe/webhook` in the Stripe Dashboard with the events `checkout.session.completed` and `customer.subscription.created`, `updated`, `deleted`, `paused` and `resumed`, and use its signing secret.

Without the three variables the app runs, the billing page says "Billing is not configured" and the webhook answers 503. In production they are required.

Stripe Tax is off. To charge tax, enable it in the Dashboard, set the products' tax code, and add `automatic_tax: { enabled: true }` and `customer_update: { address: "auto" }` to the Checkout session in `packages/billing/src/checkout.ts`.

## Assistant

Every member can ask the assistant about the organization's tickets and have it propose changes. It runs with the member's own session, so it sees what the member sees, and it never changes anything by itself: a proposal takes effect when the member confirms it. Conversations are stored and only their author can see them; the author can delete them. Each message counts against the plan's monthly AI limit (Free 50, Pro 1000, Team 5000).

1. Put an Anthropic API key in `.env` as `ANTHROPIC_API_KEY`.
2. Optionally set `ANTHROPIC_MODEL` (default `claude-opus-5-5`).

Without a key the app runs and the assistant page says it isn't configured. Tests and CI use a scripted model and need no key.

## Demo module

Tickets are a small demo domain so the tenancy rules and the agent have data to work on: every member of an organization sees its tickets, authors edit, close and delete their own, and admins and owners any. Search uses Postgres full-text search with the `english` configuration; for another language, change it in the migration and in `apps/web/src/demo/tickets/tickets.ts`.

The core imports the module in two places only, the navigation and the assistant's contribution (ESLint enforces it), so it can be removed or replaced with your own domain:

1. Delete `apps/web/src/demo/`, `apps/web/src/app/o/[slug]/(demo)/` and `apps/web/test/demo/`.
2. Remove the `demoNavLinks` import and spread from `apps/web/src/app/o/[slug]/nav-links.tsx`.
3. In `apps/web/src/server/ai/tools.ts`, replace the `demoAgent` import with an empty contribution, `{ tools: () => [], prompt: "", copy: {} }`; the assistant then answers without tools and without any ticket wording. Register your own module's tools, prompt rules and chat copy there.
4. Delete `supabase/migrations/20261126120000_demo_tickets.sql` if it was never applied to a hosted project; otherwise add a migration that drops `public.tickets` and `private.touch_ticket()`.
5. Run `yarn db:reset && yarn db:types`.

A replacement module follows the same layout: its own migration with RLS, a folder under `src/demo/` with functions that take the user's client and the organization, routes under `(demo)`, and one entry in the navigation and one contribution to the assistant (tools, prompt rules and chat copy).

## Scripts

| Command             | Description                        |
| ------------------- | ---------------------------------- |
| `yarn dev`          | Start the development server       |
| `yarn build`        | Build all workspaces               |
| `yarn lint`         | Lint all workspaces, warnings fail |
| `yarn typecheck`    | Type-check all workspaces          |
| `yarn test`         | Run tests (needs the local stack)  |
| `yarn format`       | Format the codebase with Prettier  |
| `yarn format:check` | Check formatting                   |
| `yarn docker:up`    | Build and run the app in Docker    |
| `yarn stripe:seed`  | Create Stripe products and prices  |

## Continuous integration

- **Lint, typecheck and build**: formatting, ESLint, TypeScript and a production build
- **Database**: starts the local Supabase stack, lints the schema, checks the generated types are current and runs the tests
- **Docker image**: builds the production image
- **Dependency audit**: fails on known high or critical vulnerabilities
