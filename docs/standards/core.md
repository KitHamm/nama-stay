# Core rules

Instructions for Claude Code (and humans) when starting or working on one of Kit's projects. It defines the
stack, structure and rules every project follows, so all projects line up with each other. Where an existing
project's code differs from this document, this document is the rule.

**How to read the rules**

- **MUST / NEVER** — applies to every project. No exceptions.
- **Default** — what to do unless the project has a documented reason not to.
- **App-specific** — the choice genuinely varies per project (e.g. credentials vs OAuth). Ask if unclear.

**When starting a new project:** read every file the index lists,
then follow the [New project checklist](new-project.md). Project templates (build/deploy scripts, GitHub workflows,
docker compose, prisma config, nginx vhost, PM2 ecosystem example) live in the project-kit `templates/` folder. Copy them,
don't rewrite them.

## Stack

The one list of versions: other files and projects follow it.

| Layer | Choice |
| --- | --- |
| Framework | Next.js 16, App Router, React 19, TypeScript 6.0 (`strict`) |
| Styling | Tailwind CSS v4 (`@tailwindcss/postcss`), design tokens in `@theme` |
| Validation | Zod 4 |
| Database, if any | Postgres 16, Prisma 7 with `@prisma/adapter-pg` (`database.md`) |
| Sign-in, if any | Better Auth in a new project with a database, NextAuth v5 beta otherwise (`auth.md`) |
| Tests | Vitest 5 (jsdom for UI, node for server), Testing Library; Playwright with axe for accessibility (`testing.md`) |
| Lint | ESLint 10 flat config, `eslint-config-next` (`core-web-vitals` + `typescript`) |
| Runtime | Node 24, on the server and locally, with `@types/node` on the same major |
| Shared helpers | `@kithamm/action-response`, `@kithamm/logger` (private, GitHub Packages) |
| Hosting | Next **standalone** build, PM2, nginx, Ubuntu droplet (DigitalOcean) |
| Local dev | Local `.dev` domain via Windows hosts file, WSL2 |

- **Not yet:** TypeScript 7 (`typescript-eslint`, which `eslint-config-next` uses, refuses to start with it) and Prisma 8
  (`@prisma/client` and Better Auth's adapter are still on 7). When Kit updates this table, they can go in.
- **Moving a project to a new major version** is a chore of its own, never part of a feature: one major at a time, from the
  library's upgrade guide, with every check passing. Minor and patch updates can go together. An existing project on
  TypeScript 5, ESLint 9 or Vitest 4 is not broken: it moves when Kit starts the chore.
- npm warns that some ESLint plugins inside `eslint-config-next` don't list ESLint 10 yet. That is only a warning: don't
  add `overrides`, `--force` or `--legacy-peer-deps` for it.

NEVER suggest Vercel, edge functions, serverless-only features or containers for production. Everything runs
as long-lived Node processes on one droplet.

## Naming

- Folders and route segments: `kebab-case`. Route-private folders start with `_` (`_components`).
- React component files: `PascalCase.tsx`, one main component per file, matching the export name.
- Everything else under `lib/`: `kebab-case.ts` (`login-throttle.ts`, `block-schema.ts`).
- Server Action functions end in a verb-first name (`createProduct`, `updateProduct`, `deleteOrder`). Where a
  plain function would clash with a DAL function, suffix `Action` (`saveCssAction`).
- Constants: `UPPER_SNAKE_CASE`. Types and components: `PascalCase`. Everything else: `camelCase`.

## Fix the cause

- **MUST fix a problem at its cause, with the solution the framework, library or these standards document for it.** Find
  out why it happens before changing anything, and read the docs for the installed version when unsure. If the cause is in
  shared code, correct it there.
- **NEVER ship a workaround Kit hasn't agreed to.** A workaround makes the symptom go away and leaves the cause: a
  `setTimeout`, retry or forced refresh that hides a race or stale data; a `useEffect` that patches state set wrongly
  elsewhere; a special case for the one failing input; a `catch` that swallows the error; a copy of a helper made to avoid
  correcting it; an override of a library's internals. A retry, timeout or fallback the design really needs (a flaky
  network, say) is not a workaround.
- Where no proper solution exists (a bug in a dependency, say), Kit agrees the workaround first, in the item's plan,
  `fix.md` or `chore.md`. It gets a comment saying what it works around, why, and when it can go, with a link to the
  upstream issue if there is one.

## TypeScript and code style

- **NEVER use `any`** — not `: any`, `as any`, `any[]`, `<any>`, or in generics. Use `unknown` and narrow it,
  a proper type, a generic, or `Awaited<ReturnType<typeof fn>>`. The `eslint-config-next/typescript` ruleset
  enforces `no-explicit-any` — never disable it.
- **Don't cast to silence the type checker.** `as never`, `as unknown as X` and non-null `!` assertions are not
  fixes. If a cast is genuinely unavoidable it needs a one-line comment saying why. Caught errors are `unknown`: convert with a shared `toError(error: unknown)`
  helper (`lib/to-error.ts`; in a monorepo, a shared package) that returns the value if it is an `Error` and
  `new Error(String(error))` otherwise — never `error as Error`.
- `strict: true`. No `@ts-ignore`, `@ts-nocheck`. `@ts-expect-error` only with a reason and only in tests.
  **In a workflow item, the gate stops on any suppression** (`eslint-disable`, `@ts-ignore`, `@ts-expect-error`) unless the
  approved plan's `allowed-changes` lists it (`workflow.md`), so none is added without that approval.
- `eslint-disable` is a last resort, one line at a time, with a reason (`-- why`). Don't disable
  `react-hooks/*` rules — fix the code (`testing.md`).
- **Formatting is Prettier, with the project-kit config** (`templates/config/.prettierrc.json`,
  `.prettierignore`, `.editorconfig`): **tab indentation** (width 4), **double quotes**, **semicolons**,
  trailing commas everywhere, arrow parens always, 140 columns. YAML and Markdown use 4 spaces. Imports at the
  top, `@/` alias for anything outside the current folder. Generated files and Prisma schemas are not
  formatted by Prettier (Prisma uses 2 spaces via `prisma format`). Add a `format` script
  (`prettier --write .`) and a `format:check` script (`prettier --check .`).
- Prefer `import type { X }` for type-only imports.
- Derive types from the source of truth rather than redeclaring them: from a query
  (`type Product = Awaited<ReturnType<typeof listProducts>>[number]`), from a Zod schema (`z.infer`), from Prisma
  enums. Don't re-export the full Prisma row types for a single call site.
- Validate every external input (form data, search params, request bodies, env) at the boundary, with Zod
  where the shape is non-trivial, then work with typed values. Trim strings, reject empty values before
  coercing (`Number("")` is `0`).
- Comments explain **why**, not what. The existing code comments heavily on non-obvious decisions,
  constraints and bug history — keep doing that, in full sentences, and keep them current. Don't comment
  obvious code.
- Dates: store timestamps in UTC. For wall-clock concepts (check-in 16:00, "today in London"), use one
  shared helper for the conversion and never scatter local-time getters through the code.
- Errors: catch narrowly. Map known errors to user-facing responses; log and return a generic `SERVER` error for
  anything else. Never leak raw error messages to the client.
