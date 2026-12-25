# Database (Prisma and Postgres)

- **Prisma** (the version is in `core.md`). The database URL is **not** in `schema.prisma`; it lives in `prisma.config.ts` (use the
  project-kit template) and `process.env.DATABASE_URL` at runtime. The client needs a driver adapter.
- Generator: `provider = "prisma-client"` with `output = "../generated/client"` — that is `generated/client`
  at the project root for a standard project, and `packages/db/generated/client` in a monorepo. Never use the
  legacy `prisma-client-js`. The generated folder is gitignored, ignored by ESLint (`generated/**`) and
  Prettier, and recreated by `prisma generate` (run from the `postinstall` script and in CI).
- **One client singleton**, in `lib/prisma.ts` (standard) or `packages/db/index.ts` (monorepo):

  ```ts
  import { PrismaPg } from "@prisma/adapter-pg";
  import { PrismaClient } from "@/generated/client/client";   // monorepo: "./generated/client/client"

  const globalForPrisma = globalThis as unknown as { prisma: PrismaClient };
  const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL! });
  export const prisma = globalForPrisma.prisma ?? new PrismaClient({ adapter });
  if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;
  ```

  Code imports `prisma` only from the singleton (`@/lib/prisma`, or the db package such as `@acme/db` in a
  monorepo) — never from the generated client or `@prisma/client` directly. The singleton module also
  re-exports the generated enums and an `isPrismaError(error, code)` helper.
- **Never import `prisma` in a Client Component** or in anything a Client Component imports.
- Schema conventions: `id String @id @default(cuid())`, `createdAt DateTime @default(now())`,
  `updatedAt DateTime @updatedAt` where the model changes, `@@index` on columns used in filters, enums for
  closed sets, `onDelete` stated explicitly on relations. Comment *why* a model/field is shaped the way it is.
  Keep a `docs/` data-model note for non-trivial domains and keep `schema.prisma` in line with it.
- Business rules that must hold under concurrency belong in the database (unique indexes, exclusion
  constraints) **and** in a transaction with a lock where check-then-insert is involved, not only in app code.
- Migrations: `prisma migrate dev` locally; commit the `migrations/` folder; production uses
  `prisma migrate deploy` only (via `migrate-deploy.sh` — `deployment.md`). Never edit an applied
  migration. Seed data lives in `prisma/seed.ts` (run with `tsx`); extend it rather than hand-inserting rows.
- `postinstall` / `generate` script runs `prisma generate`. CI runs it before type checking.
- `Json` columns are typed by a Zod schema at the point of read (`core.md`), not cast.
- Keep reads cheap: `select` only the fields a page needs, and fetch independent data in parallel.
- Prisma: models `PascalCase`, fields `camelCase`, enums `PascalCase` with `UPPER_SNAKE_CASE` values.

## Local database

`docker-compose.yaml` (project-kit template) runs two Postgres 16 containers: `postgres` on `5432` for
development, `postgres_test` for integration tests, each with its own named volume. Variables come from an env
file, including the host ports (`POSTGRES_PORT`, default `5432`; `POSTGRES_TEST_PORT`, default `5433`), so
projects running side by side can use different ones. Never leave the defaults on a project that is not the first:
ports are allocated from the registry file `~/postgres-ports` (see below). Start with `docker compose up -d`. Point `DATABASE_URL`
and `TEST_DATABASE_URL` at the matching ports. Mail is not in the compose file: run one shared Mailpit
outside the project and send to SMTP `localhost:1025`.

**Port registry.** `~/postgres-ports` (outside any repo, on Kit's machine) lists the local Postgres ports every
project uses, one line per project as a pair: `<dev>-<test> = <project>`, for example `5434-35 = acme-shop`
(dev `5434`, test `5435`). When setting up a project with a database: read the file; if the project is already
listed, reuse its ports; otherwise take the next free pair after the highest one listed (the first pair is
`5432-33`), append the line, and set `POSTGRES_PORT` and `POSTGRES_TEST_PORT` in the env file and the matching
`DATABASE_URL` / `TEST_DATABASE_URL` to those ports. If the file does not exist, create it starting at `5432-33`.
Check no other port in the pair is already listening (`ss -ltn`) before using it.

**A database for each item.** The feature workflow gives an item that changes the database its own copy, `<main>__<item>`, in the same
container, and changes the name in `DATABASE_URL` in the env files to match the branch (`workflow.md`). So:

- Never hard-code the development database's name, and read `DATABASE_URL` only from the env files, never from the shell.
- Add a migration only with `prisma migrate dev --name <what>`, and never run `prisma migrate reset` or `db push`. If Prisma asks to reset, the
  wrong database is in use: stop and say so.
- When two items both changed `schema.prisma`, the workflow combines them and keeps the result only if it matches both branches'
  migrations exactly. Items that change the same models should still depend on each other in `docs/feature-list.md`.
- Seed data (`prisma/seed.ts`) has to work on an empty database: a copy sometimes starts from it.

## Integration tests

- **Integration tests** run real code against the real `postgres_test` database and **never mock the db
  package**. Mock only framework edges: `@/auth` (return a session or `null`), `next/cache`,
  `next/navigation`. A shared `test-utils` package provides: `createIntegrationConfig`, `resetDatabase()`
  (truncate all tables in `beforeEach`), and row factories (`createUser`, `createProduct`, …) that fill every
  required column so a test states only what it cares about.
- **Integration tests run in parallel.** Each Vitest worker gets its own clone of the migrated test database, so
  one worker's `resetDatabase()` can't wipe another's rows. Global setup applies migrations once, then creates one
  clone per worker (`<name>_w1_test`, `_w2_test`, ... via `CREATE DATABASE ... TEMPLATE`; the `_test` suffix keeps
  them passing the guard below) and drops them afterwards, along with stale ones from a killed run. A
  `worker-db-setup` file points each worker's `DATABASE_URL` at its own clone. Global setup holds a Postgres
  advisory lock on the base database, so a second run against it fails fast rather than dropping the first run's
  clones. `createIntegrationConfig` sets `maxWorkers: getWorkerCount()`, and that must equal the number of clones
  made. **Worker count is `TEST_WORKERS`, default 2, never more than 8** (a larger value is clamped to 8). Raise it
  for a big suite on a machine with the cores for it (export `TEST_WORKERS=8`, or set it in
  `scripts/pr-gate.config.sh`); each worker costs a database clone and a Postgres connection pool. Tests must
  only assume their own data, and nothing may hard-code the base database URL.

  ```ts
  // test-utils/src/env.ts
  const DEFAULT_WORKERS = 2;
  const MAX_WORKERS = 8;
  export function getWorkerCount(): number {
    const fromEnv = Number(process.env.TEST_WORKERS);
    if (Number.isInteger(fromEnv) && fromEnv > 0) return Math.min(MAX_WORKERS, fromEnv);
    return DEFAULT_WORKERS;
  }
  ```
- The test-DB guard: the database name must end `_test`/`-test` and the host must be local (unless `CI=true`)
  or the run aborts, because tests truncate every table. CI databases must follow the same rule (the workflow
  templates use `ci_test`).
- When `test-utils` is a TypeScript workspace package, Vitest can't load the integration config natively: run
  it with `vitest run --config vitest.integration.config.mts --configLoader runner` (put the flag in the
  `test:integration` script).
- **What requires integration tests:** anything touching bookings/availability/pricing/payments/webhooks,
  expiry, constraints, authorization and row-level scoping. Presentational UI stays unit-tested.

## Migrations and deployment

- `PRISMA_DIR` defaults to `"."` (the folder that contains `scripts/` and `prisma/`), for a standard project and
  for `packages/db` alike.
- Release order with a migration: run `db:deploy:server` first, then deploy the app. The app deploy never touches the database.
- Migrations are a separate concern from app builds: the migration bundle is `schema.prisma` + `migrations/` +
  a deploy-only `prisma.config.ts` + a `package.json` pinning the same `prisma`/`dotenv` versions. The server
  needs no source checkout.

## Setting it up

Copy `templates/docker/docker-compose.yaml`; copy `templates/config/prisma.config.ts`;
   install `prisma`, `@prisma/client`, `@prisma/adapter-pg`, `pg`, `dotenv`; create the schema (generator
   `prisma-client`, output `../generated/client`), the client singleton, first migration, and `seed.ts`; add
   `"postinstall": "prisma generate"` and `generated/**` to the ESLint ignores. Monorepo: do this in
   `packages/db`. Allocate the local Postgres ports from `~/postgres-ports` ("Port registry" above): add the project
   and its new dev/test pair to that file, and use those ports for `POSTGRES_PORT` / `POSTGRES_TEST_PORT` and both
   database URLs in `.env.example` and `.env.local`, not the compose defaults.

## Also

- **Stack:** Postgres + Prisma with the `@prisma/adapter-pg` driver adapter (no Rust engine). Postgres runs on the
  same box as the apps and is **not** exposed externally.
- **Sanctioned cast:** `globalThis as unknown as { prisma: PrismaClient }` for the Prisma dev singleton.
- **Errors:** use `isPrismaError(error, "P2002")` (unique) / `"P2003"` (foreign key) to map known database errors to
  user-facing responses.
