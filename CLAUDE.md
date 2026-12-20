@AGENTS.md

# CLAUDE.md

Read [docs/project-standards.md](docs/project-standards.md) before doing any work in this repo. It defines the
stack, structure and rules this project follows.

After running `npx @kithamm/project-kit@latest update`, run `npx @kithamm/project-kit@latest changelog` and apply the migration
steps it prints (or run `/project-kit-update`). See [docs/project-kit-changelog.md](docs/project-kit-changelog.md).

## What this is

Nama-Stay ("Sit. Stay. Stretch."): a fictional dog yoga booking studio, built as a public portfolio demo of Kit's
workflow and project-kit. See [docs/project-description.md](docs/project-description.md) and
[docs/feature-list.md](docs/feature-list.md).

## Stack and project state

- Standard (single-app) Next.js 16 project, App Router, React 19, TypeScript, Tailwind v4, no `src/`.
- Postgres 16 and Prisma 7 with the `pg` driver adapter. Generated client in `generated/client` (gitignored).
- **Auth: Credentials** (email and bcrypt password, Auth.js v5 beta, JWT sessions). No registration: `/sign-in` creates a
  24-hour demo session with its own owner and admin logins (one shared password, shown once). Login throttling lives in
  `lib/auth/authorize.ts`; the role switch is the `demo-switch` Credentials provider.
- No media uploads. Not an installable web app (no service worker).
- Local domain `nama-stay.local`, dev port 3000. Public hostname `nama-stay.kitmakesthings.com`.
- Local Postgres ports 5448 (dev) and 5449 (test), allocated in `~/postgres-ports`.

## Commands

| Command                                                   | What it does                                                                                                                                     |
| --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| `docker compose --env-file .env.local up -d`              | Start dev and test Postgres                                                                                                                      |
| `npm run dev`                                             | Dev server on port 3000                                                                                                                          |
| `npm run migrate` / `npm run db:seed`                     | Create and apply a migration / run the seed (creates no users)                                                                                   |
| `npm run checks`                                          | `next typegen`, ESLint and `tsc`                                                                                                                 |
| `npm run test:silent` / `npm run test:integration:silent` | Unit tests / integration tests (need `postgres_test`)                                                                                            |
| `npm run test:a11y`                                       | Accessibility check: Playwright and axe against a production build on port 3100 (needs `postgres_test`; once: `npx playwright install chromium`) |
| `npm run format` / `npm run format:check`                 | Prettier                                                                                                                                         |
| `npm run build:local`                                     | Standalone build in `dist/nama-stay`                                                                                                             |

## Conventions specific to this project

- Env lives in `.env.local` (copy `.env.example`); Prisma, the seed, compose and the integration tests all read it.
- `deploy/` holds kit-managed server templates and is excluded from Prettier.
- Kept out of the public repo (gitignored): `docs/project-tracker.md`, `docs/designer-prompt.md`,
  `docs/design/source/` and the token and cost files (`usage.md`).
- Every model holding visitor or studio data carries a required `demoSessionId`, and DAL queries filter by it (see
  `docs/data-model.md`).
- The public site's links come from `lib/site/navigation.ts` (one list per role): add a page's link there only once the
  page exists.
