# Testing and quality

## Tests

- **Vitest.** Config files are `.mts` (a plain `.ts` config loads as CommonJS and warns on every run).
- Scripts in every app/package: `test` (`vitest run`), `test:silent` (`vitest run --reporter=dot --silent`),
  `test:integration` (`vitest run -c vitest.integration.config.mts`) and `test:integration:silent` (the same with
  `--reporter=dot --silent`). **The root `package.json` always has all four** (`test`, `test:silent`,
  `test:integration`, `test:integration:silent`), each proxying to the workspaces with `--if-present`. The `:silent`
  variants are the default: CI, the PR gate and Claude run them, and the plain ones are for debugging a failure.
- **Layout:** one `__tests__/` folder at the project (or app/package) root — the double underscore keeps it
  sorted at the top of the folder. Shared setup and helpers (`setup.ts`, mocks, fixtures) sit directly inside
  it; the tests themselves split into `__tests__/unit/` and `__tests__/integration/`, each **mirroring the
  source tree** (`app/actions/products.ts` → `__tests__/unit/app/actions/products.test.ts`). Tests are not colocated
  with source. The unit config includes only `__tests__/unit/**` (and `setupFiles: ["./__tests__/setup.ts"]`),
  so `npm test` needs no database.

  ```
  __tests__/
  ├── setup.ts            shared setup (jest-dom matchers, cleanup)
  ├── unit/<mirrors source>
  ├── integration/<mirrors source>
  └── a11y/               the accessibility check (Playwright)
  ```
- **Unit tests** mock the edges. Mock a Server Action's dependencies with `vi.hoisted` + `vi.mock`, then
  `await import()` the module under test *after* the mocks:

  ```ts
  const { findUnique } = vi.hoisted(() => ({ findUnique: vi.fn() }));
  vi.mock("@/lib/prisma", () => ({ prisma: { product: { findUnique } } }));
  vi.mock("@kithamm/logger", () => ({ createLogger: () => ({ info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() }) }));
  const { updateProduct } = await import("@/app/actions/products");
  ```
- `format:check` runs `prettier --check .`, so everything under `docs/` and the other kit-managed files must be
  listed in `.prettierignore` (the kit's template does this).
- jsdom doesn't implement `HTMLDialogElement.showModal/close` — mock them in `beforeEach` when rendering modals.
- Every project with a database or auth has Vitest set up. The minimum is a test proving the DAL rejects a
  missing session before any Prisma call; non-trivial logic (calculations, ingestion, parsing) gets unit tests.
- Every new action with logic gets tests in the same change. Auth and the DAL get tests that prove a missing or
  wrong-scope session is rejected **before** any Prisma call.
- **In the feature workflow (`workflow.md`) the builder never writes tests.** A separate test writer writes them after the
  build, from `description.md` rather than the code, and leaves a test failing when it exposes a real bug. An existing
  test changes only where the approved plan says so; the gate stops on deleted, skipped or focused tests.

## Accessibility

- **Every page is checked in a real browser**, with Playwright and axe against WCAG 2.2 AA, at desktop and phone width:
  `npm run test:a11y`, a step of the gate (a monorepo's root script runs each app's in turn). `project-kit add a11y` installs it (in each app of a monorepo):
  `playwright.config.ts`, `scripts/a11y-server.mjs` and `__tests__/a11y/axe.ts`, which are not edited, and
  `__tests__/a11y/pages.spec.ts`, which is the project's own.
- `pages.spec.ts` lists every public page, and checks the security headers (`nextjs.md`). A new public page is added to
  the list in the same change. Signed-in pages, and anything that only shows after a click (dialogs, menus, form errors),
  get a spec file of their own that calls `expectNoViolations(page)` once the page is in that state.
- `expectNoViolations` waits for the title to settle first. Next takes the old `<title>` out just before the new one goes
  in, so a scan during a navigation reports a missing title that no visitor sees. Never scan without it.
- Fix what axe finds in the page. Don't disable a rule or leave part of a page out of the scan. axe finds only some
  problems: keyboard use, focus order and sensible labels are still for the UX and UI reviewers.
- With a database, the check gets its own, beside `TEST_DATABASE_URL`, rebuilt every run. Write the script as
  `A11Y_SEED=1 playwright test` to seed it, when pages would be empty without data.

## Quality gates

- `checks` script: `next typegen && eslint && npx tsc --noEmit` (lint + types, fails on any error). Monorepo
  root `checks` runs every app's and package's checks (`npm run checks -w apps -w packages --if-present`, or a root script). Run `checks` and `test:silent` before
  finishing work. CI does not run them: the local PR gate does (`pr-flow.md`). Every workflow sets
  least-privilege `permissions` (top-level `permissions: {}` or `contents: read`) whatever the repo default is, and a
  `timeout-minutes` on every job.
