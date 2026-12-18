# Land the project scaffold on dev

## Why
`dev` is protected: changes must arrive through a pull request that passes `Branch Guard` and `local-checks`. The
initial project setup (description, feature list, app scaffold, test setup, docs and design) was built directly on a
local `dev`, so it cannot be pushed. Without this chore there is no baseline on `origin/dev` for any feature to branch
from.

## Change
The work already exists as 10 commits on local `dev` (ahead of `origin/dev`, which holds only the kit init commit).
This chore branch, `chore/project-scaffold`, is cut from that local `dev` instead of `origin/dev`, so the existing
commits are what the pull request carries. Nothing new is built. The commits are:

- project description and feature list
- Next.js 16 app with Tailwind v4, ESLint 9, Prettier
- Prisma 7 user schema, client and admin seed
- credentials auth scaffold (`auth.ts`, `auth.config.ts`, `proxy.ts`, `lib/dal`)
- Vitest unit and integration setup with per-worker database clones
- gate config for migrations, `CLAUDE.md`, docs index, conventions and deployment notes
- fix for the Vitest config loader warning (`env.ts` renamed to `env.mts`)
- extracted design (`docs/design/nama-stay/`), design tokens and brand logos in `public/brand/`

No feature behaviour: there are no pages, no sign-in page and no booking code. The demo-auth feature builds on the auth
scaffold.

## Exceptions
Changes the gate protects, made by the scaffold and needed for it to exist:

- `eslint.config.mjs`, `tsconfig.json`, `vitest.config.mts`, `vitest.integration.config.mts`: the stack's lint,
  TypeScript and test configs, created or replaced from the standards' setup.
- `scripts/pr-gate.config.sh`: `PR_REVIEWER`, `SERVICES_CMD` and the release migration settings.
- `package.json` scripts: `checks`, `format`, test and deploy scripts.

No tests are deleted or skipped, and nothing is suppressed.

## Risk
- Large diff (about 13,000 lines, mostly `package-lock.json`). The code reviewer reads the hand-written files;
  the lockfile is checked by `npm audit` in the release checks.
- Auth scaffold handles credentials and sessions. A security review is included, although there is no sign-in
  page or user input path yet.
- The integration tests need the test Postgres on port 5449; the gate starts it with `SERVICES_CMD`.
- `next-auth` is a beta (5.0.0-beta.32) and Prisma is pinned to `^7`, both flagged for later upgrade attention.

## Checklist
- [x] 1. Scaffold, auth skeleton, test setup, docs and design committed on `dev` (10 commits)
- [x] 2. Branch `chore/project-scaffold` cut from local `dev`, so the PR carries those commits

The gate and the pull request are run by `/gate` and `/create-pr`, not built, so they are not checklist steps.
