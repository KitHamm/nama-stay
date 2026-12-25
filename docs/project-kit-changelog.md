# project-kit changelog

Written for AI agents and people applying a `project-kit update`. `npx @kithamm/project-kit update` refreshes
template files but cannot make the edits that live in your own files (package.json, .gitignore, CLAUDE.md,
server config). Those are the **Migrate** steps below.

How to use it: run `npx @kithamm/project-kit changelog` to print only the entries not yet applied here (entries for
templates this project doesn't use are skipped). Do every **Migrate** step, run the **Verify** check, then run
`npx @kithamm/project-kit changelog --done`. Newest first.

Entry format: `Applies to:` lists template names (see `project-kit list`) or `all`. `Breaking:` is `yes` when
existing projects need manual edits. Steps are literal edits, not suggestions.

## 0.50.0 - 2026-12-25

Applies to: docs, config, pr-gate, app-scripts, server
Breaking: yes

- New `a11y` template (Next.js): an accessibility check of every page in a real browser, with Playwright and axe, as a
  step of the gate. `docs/standards/testing.md` says how it is used.
- Every Next.js app sends four security headers from `next.config.ts` (`docs/standards/nextjs.md`).
- Cached data is refreshed with `updateTag(tag)` or `revalidateTag(tag, "max")`. One argument to `revalidateTag` is
  deprecated.
- The stack table in `docs/standards/core.md` is the one list of versions: TypeScript 6.0, ESLint 10, Vitest 5, Node 24.
  TypeScript 7 and Prisma 8 are named as not yet. A project moves to a new major version in a chore of its own.
- `docs/standards/auth.md` recommends Better Auth for new projects with a database. Existing projects keep NextAuth.
- A release runs lint, types and tests again on `dev` as a whole before the release checks (`STEPS_MAIN`).
- A check whose npm script is missing now fails instead of passing.
- Each deploy goes to a folder of its own on the server, and a `current` link moves to it. The script then checks that the
  app answers, and puts the release before it back if it doesn't. `--rollback` goes back at any time without a build.
- New `deploy/server-backup.sh`: a nightly backup of every database on a server, each one restored to prove it works.
- `docs/standards/deployment.md` has "Running in production": a health page, error reporting to Kit's dashboard, backups.
- Deploys expect PM2 to run as the server's `deploy` user, with its ecosystem file at `~/ecosystem.config.js`.
- `docs/standards/workflow.md` covers working through a whole project: `/kit:roadmap`, `/kit:queue`, `/kit:run`, budgets and keeping
  up with `dev`. They need plugin 0.31.4.
- An item that changes the database gets its own copy of the development database (`docs/standards/database.md`, `workflow.md`). It
  works with the kit's `docker-compose.yaml` and gitignored env files as they are.
- Commands are written with their plugin name (`/kit:ship`), and the standards cover `/kit:pick-up` and the advisory round.
- `prisma.config.ts` is only installed with the `database` option. Without a database it broke the type check and the build.
- Examples in the standards no longer name real projects.

Migrate:

1. Next.js only: in each app's `next.config.ts`, add the `headers()` from the baseline in `docs/standards/nextjs.md`,
   keeping any entry the project already has after it. Remove the same headers from the nginx vhost, apart from its
   `/uploads/` location.
2. Next.js only: replace each `revalidateTag(tag)` that has one argument with `updateTag(tag)` in a Server Action, or
   `revalidateTag(tag, "max")` elsewhere (`{ expire: 0 }` instead of `"max"` where the change must show at once).
3. Next.js only, if the project has no accessibility check: run `npx @kithamm/project-kit@latest add a11y`, do what it
   prints, list the public pages in `__tests__/a11y/pages.spec.ts` and fix what it finds. In a monorepo, add a root
   `test:a11y` script that runs each app's in turn.
4. Next.js only, if it has a Playwright check of its own: in `playwright.config.ts`, replace `url` and
   `reuseExistingServer` in `webServer` with `wait: { stdout: /Ready in/ }`, remove `stdout: "ignore"`, and make sure its
   server script sends Next's output to stdout. Under WSL's mirrored networking, `url` can add minutes to every run.
5. In `scripts/pr-gate.config.sh`, which `update` leaves alone once edited: add `"accessibility|npm run test:a11y"` to
   `STEPS_CHECKS` if it isn't there, remove `--if-present` from the test steps, delete the integration tests step if the
   project has none, and make `STEPS_MAIN`:
   `("${STEPS_CHECKS[@]/--base $DEV_BRANCH/--base $MAIN_BRANCH}" "release checks|bash scripts/release-check.sh --build")`.
6. Add `test-results/` to `.gitignore`. If the project has no Prisma schema, delete `prisma.config.ts`.
7. If PM2 still runs as root on the server, set `PM2_USE_SUDO=true` in each `scripts/.deploy.env`. The ecosystem file is
   then looked for at `/root/ecosystem.config.js`. A `PM2_ECOSYSTEM` or `PM2_USE_SUDO` already set there is kept.
8. Tell Kit, don't do it: before the next deploy of each app, change its `cwd` in the server's ecosystem file to go through
   `/var/www/<app>/current`. Until then a deploy stops before it builds and changes nothing. The steps are in
   `scripts/README.md`, "Moving an app that was deployed before releases existed".
9. Add `"rollback:server": "bash scripts/build-standalone-deploy.sh --rollback"` beside each `build:deploy:server` script (a
   monorepo's root proxies it as `rollback:<app>:server`). If `RSYNC_EXCLUDES` in a `.deploy.env` holds a pattern such as
   `*.log`, replace it with plain paths.
10. Next.js only: add `app/api/health/route.ts` and `instrumentation.ts` to each app from "Running in production" in
    `docs/standards/deployment.md`, if it has none, and make sure `proxy.ts` lets `/api/health` through. Then add
    `HEALTH_PATH="/api/health"` to each app's `scripts/.deploy.env`.
11. Tell Kit, don't do it: on the server, the rest of "Running in production" (the `KMT_LOG_*` values, the nightly backup, an
    uptime check for each hostname), from steps 11, 13 and 14 of `deploy/droplet-hardening.md`.

Verify: `bash -c 'source scripts/pr-gate.config.sh; printf "%s\n" "${STEPS_MAIN[@]}"'` lists the lint and test steps before
`release checks`, and `grep -rnE "revalidateTag\([^,()]+\)" app apps lib packages` finds nothing

## 0.49.0 - 2026-12-25

Applies to: docs
Breaking: no

- `docs/standards/core.md` has a new "Fix the cause" section for every stack: problems are fixed at their cause with the
  documented solution, and a workaround needs Kit's agreement in the item's plan, `fix.md` or `chore.md`, and a comment
  saying why it is there.
- `docs/standards/workflow.md` says when a plan revised for a plan problem needs `/approve-plan`, and when the build
  carries on without it.
- `kit` plugin 0.22.0 applies both: the builder logs a failure's cause before fixing it, the code quality reviewer blocks
  workarounds nobody agreed to, and small plan revisions keep their approval and are listed in the PR.

Migrate: none (`project-kit update` refreshes the standards)

Verify: `grep -c "^## Fix the cause" docs/standards/core.md` prints 1

## 0.48.0 - 2026-12-24

Applies to: docs, pr-gate, app-scripts, db-scripts, backup
Breaking: yes

- The standards are now a short index, `docs/project-standards.md`, and one file per topic in `docs/standards/`.
  Section numbers are gone. Next.js projects get a file per option: `monorepo`, `database`, `auth`, `installable`,
  `uploads-local`, `uploads-spaces`, `private-files`, `design`, `seo`.
- New rules for uploads in DigitalOcean Spaces, and for private files with either kind of storage.
- A Next.js project that had the standards already keeps every option except `uploads-spaces` and `private-files` on
  its first update (`monorepo` if the root `package.json` has `workspaces`), for you to trim.
- The UI standards cover Figma designs: links go in `docs/design/figma.md` and `kit` plugin 0.20.0's
  `figma-extract.sh` turns them into the same `docs/design/<design>/` folder as Claude Design exports.
- Comments in the gate, deploy and backup scripts name the standards files instead of section numbers.
- `kit` plugin 0.21.0: agents read the standards files for what they are working on.

Migrate:

1. Next.js only: run `npx @kithamm/project-kit@latest status` to see `options:`. Check the project for each one
   (database: a Prisma schema; auth: `next-auth`; installable: `public/sw.js`; uploads-local: `UPLOADS_DIR`;
   design: `docs/design/`; seo: public pages) and run `npx @kithamm/project-kit@latest remove <the ones it lacks>`.
2. If it has files only some users may see, run `npx @kithamm/project-kit@latest add private-files`.
3. In `CLAUDE.md` and `docs/`, replace references to section numbers of the standards with the file in
   `docs/standards/`.

Verify: `grep -c "standards/core.md" docs/project-standards.md` prints 1 or more, and `ls docs/standards` lists no
option the project lacks

## 0.47.2 - 2026-12-18

Applies to: docs
Breaking: no

- The code-style standards (§3) now say that in a workflow item the gate stops on any `eslint-disable`, `@ts-ignore` or
  `@ts-expect-error` unless the approved plan's `allowed-changes` lists it, so the "`@ts-expect-error` is fine in tests"
  rule no longer contradicts the gate rule in §14.
- `kit` plugin 0.18.4: the test writer never adds a suppression, even in a test.

Migrate: none (`project-kit update` refreshes the standards)

Verify: `grep -c "allowed-changes" docs/project-standards.md` prints 1 or more

## 0.47.1 - 2026-12-12

Applies to: docs
Breaking: no

- The standards (§8, §13 step 6) now say a project with a database takes its local Postgres ports from the registry
  file `~/postgres-ports` (lines like `5434-35 = project`): reuse the project's pair if listed, otherwise take the next
  free pair, append it, and use it for `POSTGRES_PORT` / `POSTGRES_TEST_PORT` and both database URLs.
- `kit` plugin 0.18.2: `/new-project`'s scaffold step does this.

Migrate: none (`project-kit update` refreshes the standards; for an existing project with a database that is not in
`~/postgres-ports`, add its current ports to that file)

Verify: `grep -c "postgres-ports" docs/project-standards.md` prints 2 or more

## 0.47.0 - 2026-12-09

Applies to: docs, pr-gate
Breaking: no

- `kit` plugin 0.17.0: new `/kit:write-readme` writes the project's README (what it is, stack, running it, the plan as
  MVP / v1 / v2, a project tracker table, project-wide token usage and cost) or refreshes the sections between its
  `<!-- kit:... -->` markers. `/kit:create-pr` runs it and commits `README.md` into the PR being opened.
- `scripts/local-pr.sh` no longer counts `README.md` as a code change when deciding whether the gate has to run again.
- The standards (§12, §14) describe the README sections and say they are rebuilt, not edited by hand.

Migrate: none (update the `kit` plugin to 0.17.0; `project-kit update` refreshes `scripts/local-pr.sh` and the standards)

Verify: `grep -c "exclude)README.md" scripts/local-pr.sh` prints 1

## 0.46.0 - 2026-12-06

Applies to: docs
Breaking: yes

- The `kit` plugin is installed at user scope only. Projects no longer enable it in their own `.claude/settings.json`,
  and the standards (§9) say so.
- `kit` plugin 0.15.0:
  - `/kit:create-pr` saves each item's token usage and estimated cost, by agent and model, in its `usage.md`. The
    standards' workflow section says so.
  - The advisory issue holds the advisories from every review round, less those a later round lists as resolved.
  - `/kit:release-main` files a release's advisories in one `advisory` issue. In a monorepo, each app the release
    changes gets its own version bump. `--full` reviews the whole release again.
  - The release reviewer lists and reads every changed risk file, and can now save its report. It, the security reviewer
    and the spec writer default to high effort.
  - `/kit:new-feature`, `/kit:fix` and `/kit:chore` say how to create `checks.json` and `reviewers.json` when the shell
    is blocked.
- The workflow board, which runs from the project-kit repo, folds each card.

Migrate:
1. In `.claude/settings.json`, if present, remove `"kit@project-kit"` from `enabledPlugins` and `"project-kit"` from
   `extraKnownMarketplaces`. Remove either object if that leaves it empty. Keep every other key.
2. If `claude plugin list` doesn't show `kit` at user scope, run `claude plugin marketplace add KitHamm/project-kit`
   and `claude plugin install kit@project-kit --scope user`.

Verify: `! grep -qsE 'kit@project-kit|KitHamm/project-kit' .claude/settings.json && echo ok` prints `ok`, and
`claude plugin list` shows `kit` at user scope, at 0.15.0 or later once the plugin is updated.

## 0.45.1 - 2026-12-04

Applies to: docs
Breaking: no

No template files changed; this release is the workflow board, which runs from the project-kit repo, not this package.

- The board's **Models** button now works behind a reverse proxy with its own hostname. Anyone who can open the board,
  other devices included with `--lan`, can change the settings while no agent is running.

Migrate: none

Verify: none (restart the board from an up-to-date project-kit checkout)

## 0.45.0 - 2026-12-04

Applies to: docs
Breaking: no

- `kit` plugin 0.12.0: each workflow agent's model and effort can be changed, for every project, in
  `~/.config/kit/models.json`; it holds only what differs from the defaults. `/kit:write-spec`, `/kit:build-feature`,
  `/kit:write-tests`, `/kit:gate` and `/kit:release-main` read it when they launch an agent, and the workflow gate stops
  agents editing it. Skills that run in the main session keep their own model.
- The workflow board has a **Models** button that edits the file, from the board's own machine and only while no agent
  is running, and shows the model and effort each worker is set to.
- The standards' workflow section says the named models are the defaults.

Migrate: none

Verify: `claude plugin list` shows `kit` at 0.12.0 or later once the plugin is updated.

## 0.44.0 - 2026-12-04

Applies to: docs, pr-gate
Breaking: yes

- `kit` plugin 0.11.0: `/kit:release-main` replaces `/kit:release-pr`. One run checks `dev`, bumps the version through
  a PR it merges itself, runs the release checks, reviews the release on Opus, records it in `docs/releases/v<version>/`
  (a PR it also merges itself) and opens `dev` → `main` only when nothing blocks. `/kit:sign-off release` approves,
  merges and tags it. Fixes for blockers are ordinary `/fix` or `/chore` items you sign off.
- `release-check.sh`: also finds AWS and GitHub keys; destructive statements in new migrations fail; an `npm audit`
  advisory or a migration can be accepted for one release by name.
- The workflow board shows a release as it goes.

Migrate:

1. In `scripts/pr-gate.config.sh`, in `STEPS_MAIN`, change `bash scripts/release-check.sh` to
   `bash scripts/release-check.sh --build`.
2. If the project builds deploy artifacts, set `RELEASE_DEPLOY_BUILDS` there to the app names (for `build:deploy:<name>`
   scripts in `package.json`).
3. If `RELEASE_AUDIT_LEVEL` was raised to get past a known advisory, set it back to `high`.
4. Make sure `docs/releases/` is not gitignored.

Verify: `grep -c '|bash scripts/release-check.sh --build"' scripts/pr-gate.config.sh` prints `1`, and `claude plugin list` shows
`kit` at 0.11.0 or later.

## 0.43.0 - 2026-12-03

Applies to: docs
Breaking: no

No template files changed; this release is the `kit` plugin and the workflow board.

- `kit` plugin 0.9.2: `/kit:write-spec` commits the plan when the spec writer finishes, so the workflow's status shows
  it as waiting for `/kit:approve-plan` instead of asking for `/kit:write-spec` again.
- `kit` plugin 0.9.1: `/kit:create-pr` no longer rewrites a PR's advisory issue after a round of changes: it ticks the
  findings dealt with, adds only new ones and closes the issue when none are left.
  `/kit:request-changes advisories [numbers]` turns findings into a round of requests, and reviewers judge that code
  as the answer to them.
- `kit` plugin 0.9.0: new hooks tell the optional workflow board which agent is working. The board is in the
  project-kit repo (`board/`), not in this package: it shows the current item moving between departments, comes to your
  desk to approve a plan or review a pushed PR, and with `--lan` can be viewed from other devices.

Migrate: none

Verify: `claude plugin list` shows `kit` at 0.9.2 or later once the plugin is updated.

## 0.42.0 - 2026-12-03

Applies to: docs, config, pr-gate
Breaking: no

- **Stacks.** A project is now `next` (Next.js, the default), `expo` (Expo / React Native mobile app) or `electron`
  (Electron desktop app), recorded as `stack` in `.project-kit.json`. A manifest without one is `next`, so existing
  projects are unchanged. `project-kit init` asks for it first (`--stack=` with `--yes`); Next-only templates (`server`,
  `docker`, `app-scripts`, `db-scripts`, `backup`, `prisma.config.ts`) are refused for other stacks.
- `docs/project-standards.md` is assembled per stack with the same section numbers. Expo and Electron projects get
  their own sections 1 to 13; the PR flow (§9), GitHub Packages and template updates (§10) and the feature workflow
  (§14) are shared.
- `pr-gate.config.sh` and `.prettierignore` have Expo and Electron variants with each stack's gate steps.
- Next.js standards gain "Installable web apps" in §4 (manifest, service worker, fast update delivery, Web Push, iOS
  Safari) and a matching step in the §13 checklist. The shared PR flow says "the project's version" rather than "the
  site's".
- `scripts/check-ui-tokens.mjs` also skips `manifest.*` (a web app manifest's theme colours), `tailwind.config.*` and
  `app.config.*`.
- `kit` plugin 0.8.0: `/kit:new-project` asks for the stack first and follows that stack's checklist; agents read the
  framework docs the standards point to instead of assuming Next.js; `/kit:release-pr` describes an Expo or Electron
  release.

Migrate: none

Verify: with the `docs` template, `grep -cF 'Installable web apps' docs/project-standards.md` prints `1` in a Next.js
project.

## 0.41.0 - 2026-12-03

Applies to: docs
Breaking: no

- `kit` plugin 0.7.0: Claude Design exports saved in `docs/design/source/` are unpacked by the kit's
  `design-extract.sh` into `docs/design/<design>/` (one file per screen, `tokens.md`, `index.md`).
- `/kit:new-feature` extracts and commits new exports and adds a design round; `description.md` gains a Design section.
  `/kit:new-project` extracts existing designs and writes the Claude Design brief for the screens they don't cover.
- The spec writer maps each screen onto `@theme` tokens and shared components, the builder reads the screen it builds,
  and the UI reviewer checks the result against it.
- `docs/project-standards.md` (`docs`) describes where exports go and how they are used.

Migrate: none

Verify: with the `docs` template, `grep -cF 'Claude Design exports go in' docs/project-standards.md` prints `1`.

## 0.40.1 - 2026-12-03

Applies to: docs, pr-gate
Breaking: no

- `scripts/local-pr.sh dev` on a `feature/*`, `fix/*` or `chore/*` branch skips a step the workflow gate already passed
  (recorded in the item's `checks.json`) when nothing outside `docs/` has changed since, and says so in the PR summary.
  The new `--full` option runs every step. Steps the gate doesn't run (such as the build) always run, and the `main`
  tier is unchanged.
- `kit` plugin 0.6.0: the gate records the commit each check ran on, the builder runs lint and types after each step and
  the unit suite once at the end of its run (in fix mode it reruns only what failed), and the test writer runs only the
  test files it wrote.
- `kit` plugin 0.5.0: work from an advisory issue opens no new advisory issue (its advisories go in the PR description).
  `/kit:fix`, `/kit:new-feature` and `/kit:chore` take `#<issue> [numbers]`; for an advisory issue they list its
  numbered findings for you to pick from, and `/kit:sign-off` ticks those done and closes the issue when none are left.
- `docs/project-standards.md` (`docs`) describes both.

Migrate: none

Verify: with the `pr-gate` template, `grep -c '^gate_passed_at()' scripts/local-pr.sh` prints `1`; with the `docs`
template, `grep -cF 'An advisory issue is never' docs/project-standards.md` prints `1`.

## 0.40.0 - 2026-12-03

Applies to: docs, pr-gate
Breaking: yes

- `kit` plugin 0.4.0: `/kit:release-pr` now versions each release from what merged into `dev` since `main` (any
  `feature/*` makes a minor, the rest a patch, a major only with `--major`). The bump goes into `dev` through a small
  `release/v<version>` PR that you approve and merge before running `/release-pr` again.
- The release PR is titled `release: v<version>`, and the next `/release-pr` run tags the merged release `v<version>`.
- `/release-pr` stops if the root `package.json` on `main` or `dev` has no plain `major.minor.patch` version.
- `docs/project-standards.md` (`docs`) describes release versioning.

Migrate:
1. In the root `package.json`, if `"version"` is missing or is not a plain `major.minor.patch`, set
   `"version": "0.1.0"`. If `"private": true` is missing, add it. Merge any change into `dev` through a PR.
2. If `git fetch -q origin main && git show origin/main:package.json` shows no plain `major.minor.patch` version,
   `/release-pr` (`/release-main` since 0.44.0) cannot make the release that first takes it to `main`. Make that one release by hand: on an
   up-to-date `dev`, run `bash scripts/local-pr.sh main`, then
   `ghbot pr create --base main --head dev --title "release: v<version>" --body "First versioned release."`, and
   approve and merge it with a merge commit.

Verify: `node -p "const p=require('./package.json'); p.private === true && /^\d+\.\d+\.\d+$/.test(p.version)"` prints
`true`; with the `docs` template, `grep -cF 'First the version:' docs/project-standards.md` prints `1`.

## 0.39.0 - 2026-12-03

Applies to: docs, pr-gate
Breaking: no

- `kit` plugin 0.3.0: new `/kit:sign-off` (approves a tested PR as you, then asks about merging into `dev` and deleting
  the remote and local branches; merging closes the item's issue) and `/kit:request-changes "<what>"` (records your
  requests in the item's `feedback.md` and on the PR; `/kit:ship` builds them on the same branch and PR, with tests and
  the gate run again).
- `/kit:create-pr` no longer writes `Closes #<n>` on PRs into `dev`, which GitHub ignores there: `/kit:sign-off` closes
  the issue.
- The plugin's protection hook no longer reads a `git commit` message as shell, and its agents edit files with the
  Edit and Write tools and commit with git alone.
- `/kit:new-project` and `/kit:new-feature` run on Opus.
- `docs/project-standards.md` (`docs`) describes sign-off and requested changes.

Migrate: none

Verify: with the `docs` template, `grep -cF "**Kit's review.**" docs/project-standards.md` prints `1`.

## 0.38.0 - 2026-12-02

Applies to: pr-gate
Breaking: no

- `scripts/check-ui-tokens.mjs` skips every added line starting with `*` again, in CSS too, so comment text such as
  `* default: #fff` no longer fails the gate. A CSS rule starting with the `*` selector goes unchecked.
- `kit` plugin 0.2.3: when a branch changes nothing outside `docs/` and the files listed in `.project-kit.json`, every
  reviewer stands as passed without running. The gate's checks and protections still run.

Migrate: none

Verify: `grep -c 'function isCommentContinuation(line)' scripts/check-ui-tokens.mjs` prints `1`.

## 0.37.0 - 2026-12-02

Applies to: pr-gate
Breaking: no

- `scripts/check-ui-tokens.mjs` no longer skips a whole added line because it starts with `/*`: code after a complete
  comment is checked, and in CSS a rule starting with the `*` selector is checked too (reverted in 0.38.0).
- `kit` plugin 0.2.2: gate and release reviewers leave `docs/` and the files listed in `.project-kit.json` out of
  their diffs, and changes to only those files no longer make a review due again. The gate's checks and protections
  still cover them.

Migrate: none

Verify: `grep -c 'function isCommentContinuation' scripts/check-ui-tokens.mjs` prints `1`.

## 0.36.4 - 2026-12-02

Applies to: pr-gate
Breaking: no

- `scripts/check-ui-tokens.mjs` no longer treats `//` after `:` (such as a URL in JSX text) as a comment, handles
  backslash escapes outside strings (regex literals such as `/\//`), and in CSS strips only `/* */` comments.
- The hex colour exception for anchor-like names now applies only to a JSX attribute (`href="#add"`) or an object
  property (`{ href: "#add" }`), so other uses of those names before a hex string are checked.

Migrate: none

Verify: `grep -c 'function stripComments(line, css)' scripts/check-ui-tokens.mjs` prints `1`.

## 0.36.3 - 2026-12-02

Applies to: all
Breaking: no

- `project-kit -h`, `--help` or `help` prints the full usage and changes nothing, including after a command
  (`project-kit update --help`).
- An unknown command or an option the command does not accept now stops the run with an error before any file is
  changed.

Migrate: none

Verify: `npx @kithamm/project-kit@latest update --help` prints the usage and `git status --short` is unchanged.

## 0.36.2 - 2026-12-02

Applies to: pr-gate
Breaking: no

- `scripts/check-ui-tokens.mjs` strips comments only outside string literals, so code after strings such as
  `accept="image/*"` or `"https://..."` on the same line is still checked, and comments such as `{/* note */}` are
  ignored.
- The hex colour exception for anchor-like names (`href`, `to`, `id`, `htmlFor`, `name`, `key`, `anchor`) now covers
  the property form (`href: "#add"`) as well as the attribute form.

Migrate: none

Verify: `grep -c 'function stripComments' scripts/check-ui-tokens.mjs` prints `1`.

## 0.36.1 - 2026-12-02

Applies to: pr-gate
Breaking: no

- `scripts/check-ui-tokens.mjs` no longer flags non-colours. In code, a hex colour is only flagged when it is the whole
  string literal, so text such as "Booking #1234" passes, as do `href`, `to` and `id` values. Hex values in CSS are
  still flagged outside the `@theme` file, and trailing comments are ignored.
- `kit` plugin 0.2.1: the gate no longer reports a gate config file that mentions `ui-tokens-allow` as an added lint or
  type check suppression.

Migrate: none

Verify: `grep -c 'css: true' scripts/check-ui-tokens.mjs` prints `1`.

## 0.36.0 - 2026-12-02

Applies to: docs, pr-gate, config, commands, claude-web
Breaking: yes

- `scripts/pr.sh` and the `pr-dev` / `pr-main` aliases are gone. PRs go through the `kit` plugin: `/kit:create-pr`
  into `dev`, `/kit:release-pr` into `main`. `local-pr.sh main` no longer needs a saved release review, and
  `REQUIRE_RELEASE_REVIEW` is gone.
- The `commands` and `claude-web` templates are retired. The plugin, run locally, provides the commands.
- New `scripts/check-ui-tokens.mjs` (`pr-gate`): a gate step that fails on colour literals, inline styles and arbitrary
  Tailwind values in lines added since `dev`. `ui-tokens-allow` marks a deliberate exception. `.prettierignore`
  (`config`) excludes the script.
- `PR_REVIEWER` is now your own GitHub login: the review bot opens the PRs and your approval merges them.
- Standards: new §14 Feature workflow; §9 (tests, git workflow, PR flow, `.claude/` tracking, `.gitignore` baseline),
  §11, §12 and §13 updated to match.
- `init --yes` takes the answers as flags: `--db`, `--monorepo`, `--apps=`, `--with=`, `--without=`, `--git`,
  `--remote=`.

Migrate:
1. Delete `scripts/pr.sh` if present, remove its `"scripts/pr.sh"` entry from `files` in `.project-kit.json`, and
   remove the `pr-dev` and `pr-main` functions from `~/.bashrc` or `~/.zshrc`.
2. In `scripts/pr-gate.config.sh`: delete the `# --- release review` section (its comments and
   `REQUIRE_RELEASE_REVIEW`), and set `PR_REVIEWER` to your own GitHub login.
3. In the same file, add `"ui tokens|node scripts/check-ui-tokens.mjs --base ${DEV_BRANCH:-dev}"` to `STEPS_CHECKS`
   after the `lint and types` step (if there is no `STEPS_CHECKS`, do 0.20.2's step 1 first), and below that array add
   `export UI_TOKENS_IGNORE=""`.
4. In `.gitignore`: remove the lines `!.claude/commands/`, `!.claude/hooks/` and `.claude/reviews/release-*.md`; add
   `!.claude/release-review-checklist.md` after the `.claude/*` line; add `docs/project-tracker.md`.
5. Delete any local `.claude/reviews/release-*.md` files; release reports now live in the release PR.
6. If `.project-kit.json` has files with `"entry": "commands"`: delete those files from `.claude/commands/` (keep your
   own) and remove their entries from `.project-kit.json`.
7. If it has files with `"entry": "claude-web"`: delete `.claude/hooks/session-start.sh` and its `SessionStart` entry
   in `.claude/settings.json` (keep `.npmrc`), and remove those entries from `.project-kit.json`.
8. Make sure the `kit` plugin is installed at user scope (`claude plugin marketplace add KitHamm/project-kit`, then
   `claude plugin install kit@project-kit --scope user`). Don't enable it in the project's `.claude/settings.json`.
9. If `.prettierignore` was modified locally and not updated, add `scripts/check-ui-tokens.mjs` under its kit-managed
   files. If ESLint lints `scripts/`, add `scripts/check-ui-tokens.mjs` to the ignores in `eslint.config.mjs`.
10. Make sure the `ghbot` wrapper is on the `PATH` and allowed to open PRs.

Verify: `test ! -e scripts/pr.sh && ! grep -q REQUIRE_RELEASE_REVIEW scripts/pr-gate.config.sh && ! git check-ignore -q .claude/release-review-checklist.md && git check-ignore -q docs/project-tracker.md && echo ok`
prints `ok`, and `node scripts/check-ui-tokens.mjs --base dev` and `npm run format:check` pass.

## 0.35.0 - 2026-11-19

Applies to: docs, pr-gate, commands
Breaking: no

- Standards §9: integration tests run in parallel, one cloned test database per Vitest worker. Worker count is
  `TEST_WORKERS`, default 2, clamped to a maximum of 8.
- `scripts/pr-gate.config.sh` exports `TEST_WORKERS` (default 2) so the gate's integration step uses it.
- Standards §9: the root `package.json` always has `test`, `test:silent`, `test:integration` and
  `test:integration:silent`. The silent variants are the default; the PR gate's integration step now runs
  `test:integration:silent`.
- `/add-tests` runs `test:silent` and `test:integration:silent`.

Migrate:
1. In `pr-gate.config.sh`, add above the steps: `export TEST_WORKERS="${TEST_WORKERS:-2}"`, and change the
   integration step to `npm run test:integration:silent --if-present`.
2. Make sure the root `package.json` has all four scripts, each proxying to the workspaces, and that every
   app/package with integration tests has `test:integration:silent` (`--reporter=dot --silent`). Example root:
   `"test:integration:silent": "npm run test:integration:silent --workspaces --if-present"`.
3. In projects with a `test-utils` package, set up per-worker clones as described in §9 (global setup clones the base
   database per worker; a setup file swaps in the worker's `DATABASE_URL`; `maxWorkers: getWorkerCount()`).

Verify: `grep TEST_WORKERS scripts/pr-gate.config.sh` and `npm run test:integration:silent`

## 0.34.1 - 2026-11-13

Applies to: backup
Breaking: no

- `backup.sh` shows rsync progress while copying (a progress line and transfer summary; per-file listing on rsync older
  than 3.1) and a byte counter for the Postgres dump when `pv` is installed.
- The pre-flight check now prints what it is doing (config file, server, steps) and each step prints `==> step` and `ok`.

Migrate: none

Verify: `npm run backup:server -- --list`

## 0.34.0 - 2026-11-13

Applies to: backup
Breaking: no

- New `backup` template: `scripts/backup.sh` pulls Postgres, nginx, letsencrypt, the PM2 config and chosen folders
  from the server to this machine over SSH. Config lives in the gitignored `scripts/backup.env` (copy
  `scripts/backup.env.example`); choose steps with `BACKUP_STEPS`.
- Before connecting, `backup.sh` checks that every chosen step has the settings it needs (`BACKUP_ECOSYSTEM` for
  `ecosystem`, absolute `BACKUP_PATHS` for `paths`, the SSH key file) and lists every problem at once.

Migrate:
1. Add a root-level `package.json` script so the backup runs as `npm run backup:server`:
   `"backup:server": "bash scripts/backup.sh"`. For a one-off run of some steps:
   `npm run backup:server -- postgres nginx`.
2. Copy `scripts/backup.env.example` to `scripts/backup.env`, fill it in, and add `scripts/backup.env` to
   `.gitignore` (the script refuses to run otherwise).

Verify: `npm run backup:server -- --list` prints the step names.

## 0.33.0 - 2026-11-05

Applies to: docs, commands
Breaking: yes

- Corrects 0.32.0: its Migrate section told projects to edit their application code (Prisma model, storage module,
  `next.config.ts`, `<Image>` usage). The changelog does not do that; the standards change in 0.32.0 is enforced by
  `/standards-check`. If you already applied 0.32.0's old steps, nothing needs undoing. If you did not, do not
  follow them.
- `/standards-check` item 7 now reports each image-upload gap on its own line (see 0.32.0).

Migrate: none. Run `/standards-check` to find what your project needs to change.

Verify: `npx @kithamm/project-kit status` prints `changelog applied up to 0.33.0` after `changelog --done`.

## 0.32.0 - 2026-11-05

Applies to: docs, commands
Breaking: yes

- Image uploads are now converted on upload (§7): the stored file is `uploads/images/<uuid>.webp` (original not
  kept, EXIF-rotated, capped width, never enlarged) with a thumbnail of the same filename in
  `uploads/images/thumb/<uuid>.webp`. SVG is stored as-is with no thumbnail. sharp runs with `concurrency(1)`.
- The upload row gains a nullable thumbnail url and stores the stored image's `width`/`height` and `image/webp` as
  its mime type. `deleteUpload` and `resolveUploadUrl` cover the thumbnail. A failed conversion or thumbnail fails
  the upload (unlike a video poster).
- The Next image optimizer is off: the `next.config.ts` baseline sets `images: { unoptimized: true }` and `<Image>`
  is given the stored dimensions. `images.remotePatterns`, `dangerouslyAllowLocalIP` and
  `NODE_TLS_REJECT_UNAUTHORIZED=0` are no longer needed for uploads.
- `/standards-check` item 7 checks all of the above.

Migrate: none. This release changes the standards, not your files. Code changes to a project come from running
`/standards-check`, which reports each gap (optimizer not disabled, no webp conversion, no `thumb/` file, no
thumbnail url or dimensions on the upload row, leftover `remotePatterns` or TLS workarounds) for you to fix.

Verify: `npx @kithamm/project-kit status` prints `changelog applied up to 0.32.0` (or later) after `changelog --done`.

## 0.31.0 - 2026-10-31

Applies to: docker
Breaking: yes

- `docker-compose.yaml` now starts with `name: ${PROJECT_NAME}`, so the compose project (container and network
  prefix) is set from `.env` instead of the folder name. `env.example` gains `PROJECT_NAME`.

Migrate:
1. Add `PROJECT_NAME=<repo or folder name>` to your docker `.env` (and any `--env-file` you use). Without it the
   compose project name is empty.

Verify: `docker compose config | head -1` prints `name: <your project name>`.

## 0.30.0 - 2026-10-30

Applies to: pr-gate, docs
Breaking: no

- The main tier of the local gate (`pr-main`) no longer re-runs lint, types, unit and integration tests or the builds.
  Every commit on `dev` already passed them in the dev tier, so a release that only needs a doc fix no longer pays for
  them again. It still requires a current release review and runs the fast `release-check.sh` hygiene scan.

Migrate:
1. Optional (`scripts/pr-gate.config.sh` is yours, `update` does not touch it): replace `STEPS_MAIN` with
   `STEPS_MAIN=( "release checks|bash scripts/release-check.sh --build" )` (`--build` since 0.44.0).

Verify: `grep -A2 '^STEPS_MAIN' scripts/pr-gate.config.sh` shows only the `release checks` step.

## 0.29.0 - 2026-10-26

Applies to: pr-gate, docs, push-checks, pr-checks, pr-checks-db, pr-checks-monorepo-db
Breaking: yes

- CI no longer lints, type checks, tests or builds. The local gate (`scripts/local-pr.sh`) already runs all of it, and
  a CI build is not the artifact that ships. The templates `push-checks`, `pr-checks`, `pr-checks-db` and
  `pr-checks-monorepo-db` are removed (`update` and `add` now warn about them instead of failing).
- The only CI job is `Branch Guard` (`.github/workflows/branch-guard.yml`, installed by `pr-gate`). It replaces
  `PR Build` and only fails a PR into `main` that does not come from `dev`.
- The `dev` and `main` rulesets now require `Branch Guard` instead of `PR Build`.
- The `local-checks` status stays honor-system, and with CI checks gone nothing independent verifies it. The docs say so.

**Do these in order, and merge them close together.** The live rulesets still require `PR Build` until step 5. If you
skip it, nothing reports `PR Build` and every PR is blocked.

Migrate:
1. Delete `.github/workflows/push-checks.yml` and `.github/workflows/pr-checks.yml` (a monorepo or Prisma project's
   variant was installed under that same name).
2. Remove the `push-checks`, `pr-checks`, `pr-checks-db` and `pr-checks-monorepo-db` entries from `.project-kit.json`,
   including their files, if `project-kit status` lists them.
3. Run `npx @kithamm/project-kit update` to install `.github/workflows/branch-guard.yml`, the updated rulesets and docs.
4. If you edited the rulesets by hand, change the required context `PR Build` to `Branch Guard` in
   `.github/rulesets/protect-dev.json` and `.github/rulesets/protect-main.json`.
5. Run `bash scripts/apply-rulesets.sh` so the live rulesets require `Branch Guard`.
6. Optional: no workflow uses the `GH_PACKAGES_TOKEN` secret any more. Remove it (Actions and Dependabot) if nothing else does.

Verify: `ls .github/workflows` shows `branch-guard.yml` and `pr-guard.yml` only,
`grep -h '"context"' .github/rulesets/*.json` shows `Branch Guard` and `local-checks` twice each, and
`grep -rn "PR Build" .github` prints nothing.

## 0.28.0 - 2026-10-25

Applies to: docker, docs
Breaking: no

- `docker-compose.yaml`: the Postgres host ports are now variables, `${POSTGRES_PORT:-5432}` and
  `${POSTGRES_TEST_PORT:-5433}`, so projects running side by side can use different ports. The defaults match the old
  ports, so nothing changes unless you set them.
- `docker-compose.yaml`: the `mailpit` service is removed. Run one shared Mailpit outside the project and send mail to
  SMTP `localhost:1025` (inbox at http://localhost:8025).
- `env.example` gains `POSTGRES_PORT` and `POSTGRES_TEST_PORT`.

Migrate:
1. Only if you want non-default ports: add `POSTGRES_PORT=<port>` and `POSTGRES_TEST_PORT=<port>` to your `.env`, and
   change the ports in `DATABASE_URL` and `TEST_DATABASE_URL` to match.
2. If your project used the compose Mailpit, start a standalone one instead (eg `docker run -d --name mailpit -p 1025:1025 -p 8025:8025 axllent/mailpit`),
   and run `docker compose up -d --remove-orphans` to clear the old container.

Verify: `docker compose config | grep published`

## 0.27.0 - 2026-10-24

Applies to: server
Breaking: no

- New `deploy/droplet-hardening.md` in the `server` template: a project-agnostic, tick-as-you-go checklist for setting up
  a fresh Ubuntu 24.04 DigitalOcean droplet (admin user, SSH lockdown and port change, UFW, fail2ban, automatic
  updates, Cloud Firewall, nginx default-deny, Postgres, deploy user with nvm and PM2, certbot).

Migrate: none. `npx @kithamm/project-kit@latest update` adds the new file; nothing in your own files needs editing.

Verify: `test -f deploy/droplet-hardening.md`

## 0.26.1 - 2026-10-23

Applies to: pr-checks-db, pr-checks-monorepo-db
Breaking: no

- The "Start Postgres" step in `.github/workflows/pr-checks.yml` was racy and failed intermittently. The postgres image
  runs a temporary init server (Unix socket only) and then restarts, so `pg_isready` passed against it and the next
  `psql` call hit "the database system is shutting down". The wait now runs `select 1` over TCP (`-h 127.0.0.1`), which
  the init server cannot answer, with up to 60 retries.

Migrate:

1. If `npx @kithamm/project-kit@latest update` reported `.github/workflows/pr-checks.yml` as modified locally, edit it
   by hand. In the "Start Postgres" step, replace the two `pg_isready` lines (the retry loop and the check after it) with:
   ```
   for i in $(seq 1 60); do docker exec pg psql -h 127.0.0.1 -U test -d test -c "select 1" && break; sleep 1; done
   docker exec pg psql -h 127.0.0.1 -U test -d test -c "select 1"
   ```
   Leave the `docker run` line and any `create database` line as they are.

Verify: `grep -c "pg_isready" .github/workflows/pr-checks.yml` prints `0`, and
`grep -c "psql -h 127.0.0.1" .github/workflows/pr-checks.yml` prints `2`.

## 0.26.0 - 2026-10-23

Applies to: app-scripts
Breaking: no

- `scripts/build-standalone-deploy.sh`: new optional `PM2_ENVIRONMENT` in `scripts/.deploy.env` sets the ecosystem env
  block restarted with `--env` (eg `production` or `staging`). Default `production`, so behaviour is unchanged; set it
  to `""` to leave `--env` out. Only used when `PM2_ECOSYSTEM` is set.

Migrate: none (`npx @kithamm/project-kit update` refreshes the scripts). Optionally add `PM2_ENVIRONMENT="staging"` to
`scripts/.deploy.env` for a staging server.

Verify: `grep -c 'PM2_ENVIRONMENT' scripts/build-standalone-deploy.sh` prints `2` or more.

## 0.25.0 - 2026-10-22

Applies to: pr-gate
Breaking: no

- `scripts/pr.sh`: the `main` tier's `/release-review` now runs with `--model claude-opus-5-5`.
- `scripts/pr.sh`: `/open-pr` now runs non-interactively (`-p`) with `--model claude-sonnet-5-5 --effort low`. Its
  tool calls (`git`, `gh pr list`, `gh pr create`) must be allowed in your Claude settings, or the PR is not opened.

Superseded in part by 0.36.0: `scripts/pr.sh`, the `pr-dev` / `pr-main` aliases and the `commands` template are
retired. Skip any step or check in this entry that involves them.

Migrate: none (`npx @kithamm/project-kit update` refreshes `scripts/pr.sh`).

Verify: `grep -c 'claude --model claude-sonnet-5-5 --effort low -p' scripts/pr.sh` prints `1`.

## 0.24.2 - 2026-10-22

Applies to: config
Breaking: no

- `.prettierignore`: excludes `.github/rulesets/`, so formatting no longer rewrites the kit-managed ruleset JSON that
  `project-kit update` overwrites.

Migrate: none (`npx @kithamm/project-kit update` refreshes `.prettierignore`).

Verify: `grep -c '^.github/rulesets/$' .prettierignore` prints `1`.

## 0.24.1 - 2026-10-22

Applies to: docker
Breaking: no

- `docker-compose.yaml`: the `mailpit` comment no longer claims integration tests mock `sendEmail` (that was
  project-specific).

Migrate: none (`npx @kithamm/project-kit update` refreshes `docker-compose.yaml`).

Verify: `grep -c sendEmail docker-compose.yaml` prints `0`.

## 0.24.0 - 2026-10-21

Applies to: commands, pr-gate, docs
Breaking: yes

- `/pr-review` and `/release-review` put their summary in the approve or request-changes review itself, so it appears
  once on the PR. A separate PR comment is posted only if the review call fails.
- The `dev` and `main` rulesets require 1 approving review (was 0). The review bot's approval satisfies it.
- New `PR_REVIEWER` in `scripts/pr-gate.config.sh`: the GitHub username(s) `/open-pr` (`pr-dev` / `pr-main`) requests
  as reviewer with `gh pr create --reviewer`. Empty requests nobody.
- `/open-pr main` submits the release review as the bot's review on the new release PR (`/release-review` runs before
  the PR exists): approve when the review is current, a comment asking for a re-run when it is stale.

Superseded in part by 0.36.0: `scripts/pr.sh`, the `pr-dev` / `pr-main` aliases and the `commands` template are
retired. Skip any step or check in this entry that involves them.

Migrate:
1. Run `npx @kithamm/project-kit update` to refresh the commands and docs.
2. In `scripts/pr-gate.config.sh`, add above the `# --- services` section:
   ```
   # --- reviewer -----------------------------------------------------------------------------------------------------
   # GitHub login requested as reviewer on every PR that /open-pr opens (pr-dev and pr-main), eg the review bot account.
   # "" requests nobody. Comma-separate several logins. Each needs access to the repo.
   PR_REVIEWER=""
   ```
   and set it to the bot's username (`ghbot api user --jq .login`).
3. In `.github/rulesets/protect-dev.json` and `.github/rulesets/protect-main.json`, set
   `"required_approving_review_count"` to `1` (`update --force` overwrites them with the template), then run
   `bash scripts/apply-rulesets.sh`.
4. Make sure the `ghbot` wrapper allows `pr review`, and that the bot account has write access to the repository.

Verify: `grep -h required_approving_review_count .github/rulesets/*.json` shows 1 twice, `grep -q '^PR_REVIEWER=' scripts/pr-gate.config.sh && echo ok` prints `ok`, and `grep -q 'ghbot pr review' .claude/commands/open-pr.md && echo ok` prints `ok`.

## 0.23.0 - 2026-10-21

Applies to: commands
Breaking: yes

- `/pr-review` and `/release-review` run every GitHub command through `ghbot` instead of `gh`. `ghbot` is a wrapper
  around `gh` logged in as a separate review bot account, so comments, reviews and issues come from the bot.
- `/pr-review` submits a GitHub review after its PR comment: `--approve` for APPROVE, `--request-changes` otherwise.
- `/release-review` now comments on the open release PR (skipped if none exists yet) and approves on `Ready` /
  `Ready with follow-ups`, or requests changes on `Not ready`.
- Commands used: `pr diff`, `pr view`, `pr list`, `pr comment`, `pr review`, `issue list`, `issue create`,
  `label create`. A bot approval counts towards "required approving review" branch protection.

Superseded in part by 0.36.0: `scripts/pr.sh`, the `pr-dev` / `pr-main` aliases and the `commands` template are
retired. Skip any step or check in this entry that involves them.

Migrate:
1. Run `npx @kithamm/project-kit update` to refresh `.claude/commands/pr-review.md` and `release-review.md`.
2. Make sure a `ghbot` executable is on the `PATH` of every machine or session that runs these commands, wrapping
   `gh` with the bot account's token (for example `GH_TOKEN="$BOT_GH_TOKEN" exec gh "$@"`), and that it allows the
   subcommands listed above.
3. Give the bot account write access to the repository so it can comment, review and open issues.

Verify: `ghbot auth status` shows the bot account, and `grep -c ghbot .claude/commands/pr-review.md` prints a number
above 0.

## 0.22.0 - 2026-10-21

Applies to: pr-gate
Breaking: no

- `scripts/local-pr.sh` saves each step's output to `<git-dir>/local-pr-step.log`. When a step fails, it lists the
  failed tests (vitest, jest, node:test, pytest, go test) and the log path before stopping, so you no longer have to
  scroll through hundreds of tests to find them. Steps run with `FORCE_COLOR=1` (unless already set) so output keeps
  its colours through `tee`.

Migrate: none (`npx @kithamm/project-kit update` refreshes `scripts/local-pr.sh`).

Verify: `grep -q local-pr-step.log scripts/local-pr.sh && echo ok` prints `ok`.

## 0.21.0 - 2026-10-21

Applies to: docker
Breaking: no

- `docker-compose.yaml` adds a `mailpit` service (`axllent/mailpit:v1.27.8`): SMTP on `localhost:1025`, inbox at
  `http://localhost:8025`. Mail is kept in memory only, so a restart empties the inbox.

Migrate: none (`npx @kithamm/project-kit update` refreshes `docker-compose.yaml`; run `docker compose up -d` to start
Mailpit).

Verify: `docker compose config --services` lists `mailpit`.

## 0.20.3 - 2026-10-19

Applies to: pr-gate
Breaking: no

- `pr-main` runs `/release-review` with `claude -p --effort high`, so the release review always runs at high effort
  whatever the session default is.

Superseded in part by 0.36.0: `scripts/pr.sh`, the `pr-dev` / `pr-main` aliases and the `commands` template are
retired. Skip any step or check in this entry that involves them.

Migrate: none (`npx @kithamm/project-kit update` refreshes `scripts/pr.sh`).

Verify: `grep -c 'claude -p --effort high "/release-review' scripts/pr.sh` prints `1`.

## 0.20.2 - 2026-10-17

Applies to: pr-gate, docs
Breaking: no

- `pr-main` built every app twice: `STEPS_MAIN` repeated all of `STEPS_DEV`, plain build included, and then
  `release-check.sh --build` ran the deploy builds, which run the same `next build` with production settings. The
  shared steps now live in `STEPS_CHECKS`; `STEPS_DEV` adds the plain build and `STEPS_MAIN` adds only
  `release-check.sh --build`.
- `release-check.sh --build` runs `RELEASE_BUILD_CMD` (default `npm run build`) when `RELEASE_DEPLOY_BUILDS` is empty,
  instead of only warning, so a release is still built without deploy builds.

Migrate:
1. Optional: nothing breaks without it, `pr-main` just keeps building every app twice. `scripts/pr-gate.config.sh`
   is project-owned and `update` does not change it. Edit it:
   - Add `STEPS_CHECKS=( ... )` holding every current `STEPS_DEV` entry except the build entry (`"build|..."`).
   - Set `STEPS_DEV=( "${STEPS_CHECKS[@]}" "<the build entry, unchanged>" )`.
   - Set `STEPS_MAIN=( "${STEPS_CHECKS[@]}" "release checks and deploy builds|bash scripts/release-check.sh --build" )`,
     keeping any other main-only entries the file already had.
2. Only if `RELEASE_DEPLOY_BUILDS` is empty and the build entry's command is not `npm run build`: add
   `RELEASE_BUILD_CMD="<the build entry's command>"` under `RELEASE_DEPLOY_BUILD_PREFIX`.

Verify: `bash -c 'source scripts/pr-gate.config.sh; printf "%s\n" "${STEPS_MAIN[@]}"' | grep -c '^build|'` prints `0`,
and the same with `STEPS_DEV` prints `1`.

## 0.20.1 - 2026-10-17

Applies to: commands, pr-gate
Breaking: no

- Release review issues now show in the release PR's thread, like `/pr-review`'s. The review opens them before the
  PR exists, so they could not mention it. `/open-pr main` now comments `Found by the release review for #<PR>.` on
  each issue in the report after creating the PR, and on a re-run with the PR already open, `pr.sh main` links any
  issue that does not mention the PR yet.

Superseded in part by 0.36.0: `scripts/pr.sh`, the `pr-dev` / `pr-main` aliases and the `commands` template are
retired. Skip any step or check in this entry that involves them.

Migrate: none. Both files are refreshed by `npx @kithamm/project-kit@latest update`.

Verify: `grep -c "gh issue comment" .claude/commands/open-pr.md scripts/pr.sh` prints a non-zero count for both files.

## 0.20.0 - 2026-10-17

Applies to: commands
Breaking: no

- `/release-review` opens a GitHub issue per finding (Must Fix, High, Medium/Low), labelled `review-item` like
  `/pr-review`'s, titled `[release][SEVERITY] ...`, so `/commit` closes them as fixes land. A re-run reuses an open
  issue for the same finding instead of opening a duplicate, and the report gives each finding its issue number.
- The report has to show its evidence: each "Checked and clean" entry names the files read in that run, and says
  when a statement rests only on a grep hit or an earlier review.
- An earlier release review stands in only for paths unchanged since its `Reviewed commit:`, and its results are
  restated, never "see v2" (earlier release reviews are gitignored and never reach the PR).
- Step 3.1 reads the auth enumeration tests and lists every added action, route handler, page and layout they miss,
  with whether it calls its `require*()` first, or says there are none.

Superseded in part by 0.36.0: `scripts/pr.sh`, the `pr-dev` / `pr-main` aliases and the `commands` template are
retired. Skip any step or check in this entry that involves them.

Migrate: none. The command is refreshed by `npx @kithamm/project-kit@latest update`. `pr-main` now needs `gh` logged in
with permission to create issues and labels (it already needed it for PRs and statuses).

Verify: `grep -c "Open an issue per finding" .claude/commands/release-review.md` prints `1`.

## 0.19.2 - 2026-10-17

Applies to: commands
Breaking: no

- `/release-review` runs no tests. It was told to run the DAL/auth tests, which `local-pr.sh main` runs again straight
  after it (and CI a third time); it now checks only what those tests cannot, the actions, route handlers, pages and
  layouts added since `main` that they do not enumerate. `Bash(npm run:*)` and `Bash(npx vitest:*)` are no longer
  allowed, so an unattended run cannot start arbitrary scripts.
- The "Running commands" section lists every allowed command instead of giving examples, so a `--stdout` run no longer
  reports tests or other commands as unavailable when they are simply not its job. `git ls-files`, `git grep` and
  `git show` are now allowed.

Superseded in part by 0.36.0: `scripts/pr.sh`, the `pr-dev` / `pr-main` aliases and the `commands` template are
retired. Skip any step or check in this entry that involves them.

Migrate: none. The command is refreshed by `npx @kithamm/project-kit@latest update`.

Verify: `grep -c "Run no tests at all" .claude/commands/release-review.md` prints `1`.

## 0.19.1 - 2026-10-17

Applies to: commands, pr-gate
Breaking: no

- `/release-review --stdout` (run by `pr-main`) could come back "incomplete, git commands blocked": it chained
  commands (`git fetch; git log ... | tail`), or used `cd` or `git -C`, and in `claude -p` any of those needs approval
  nobody can give. The command now says to run one allowed command per call from the project root, with no fetch,
  pipes, `cd` or `-C`, to read files with Read/Grep/Glob, and to retry a denied call in that plain form first.
- `pr.sh main` fetches `dev` as well as `main` before the review, so the review never needs to fetch.

Superseded in part by 0.36.0: `scripts/pr.sh`, the `pr-dev` / `pr-main` aliases and the `commands` template are
retired. Skip any step or check in this entry that involves them.

Migrate: none. Both files are refreshed by `npx @kithamm/project-kit@latest update`.

Verify: `grep -c "Running commands" .claude/commands/release-review.md` prints `1`, and `grep -c 'DEV_BRANCH"$'
scripts/pr.sh` prints `1`.

## 0.19.0 - 2026-10-17

Applies to: pr-gate, commands, docs
Breaking: yes

- `pr-main` no longer commits the release review to `dev`. `dev` only takes changes by PR, so the commit could never be
  pushed: a Not ready review stranded it on the local `dev`, and a Ready one made the gate's push fail. Release reviews
  (`.claude/reviews/release-*.md`) are now gitignored: the gate reads the local file, and `/open-pr main` puts the
  whole report in the release PR's body, which is its record. `pr.sh` stops if the file is not gitignored.
- No back-merge after a release. `protect-main` allows only merge commits, and `pr.sh` / `local-pr.sh main` accept an
  `origin/main` that is ahead of the branch only by release merges (a merge commit whose tree equals its `dev` parent,
  with that parent in the branch). A squash or rebase release, or a direct commit on `main`, still fails the check.

Superseded in part by 0.36.0: `scripts/pr.sh`, the `pr-dev` / `pr-main` aliases and the `commands` template are
retired. Skip any step or check in this entry that involves them.

Migrate:
1. `.gitignore`: add the line `.claude/reviews/release-*.md`. If the file has a `!.claude/reviews/` line, put it
   after that line, or the un-ignore wins.
2. If `npx @kithamm/project-kit@latest update` reported `.github/rulesets/protect-main.json` as modified locally, add
   `"allowed_merge_methods": ["merge"]` to the `parameters` of its `pull_request` rule by hand.
3. Apply the rulesets: `bash scripts/apply-rulesets.sh` (needs `gh` with admin rights on the repo).
4. If `dev` has a local `docs(review): release review` commit that was never pushed (`git log --oneline origin/dev..dev`
   shows only that), drop it and keep the report as an ignored file: `git reset origin/dev`.

Verify: `git check-ignore -v .claude/reviews/release-x.md` prints the new `.gitignore` line, `grep -c
only_release_merges_ahead scripts/local-pr.sh` prints `2`, and `gh api repos/{owner}/{repo}/rules/branches/main --jq
'.[] | select(.type == "pull_request") | .parameters.allowed_merge_methods'` prints `["merge"]`.

## 0.18.5 - 2026-10-17

Applies to: pr-checks, pr-checks-db, pr-checks-monorepo-db
Breaking: no

- `PR Build` into `dev` no longer runs for a PR that changes only `.project-kit.json` (a `project-kit update`), rulesets,
  `.claude/` or `.vscode/`. They matched `.json` in `CODE_PATTERN`; the new `NOT_CODE_PATTERN` drops them first.
- The "no code changes" test no longer uses `grep -q` in a pipeline, which under the runner's `pipefail` could read a
  very large PR as having no code.

Migrate:
1. If `npx @kithamm/project-kit@latest update` reported `.github/workflows/pr-checks.yml` as modified locally, edit it
   by hand in the "Detect what changed" step: add the `NOT_CODE_PATTERN` line under `CODE_PATTERN` in `env`, add its
   comment line, and replace the `elif` line, all copied from the template that matches this project
   (`npx @kithamm/project-kit@latest list` names it).

Verify: `grep -c "NOT_CODE_PATTERN" .github/workflows/pr-checks.yml` prints `3`.

## 0.18.4 - 2026-10-17

Applies to: pr-checks, pr-checks-db, pr-checks-monorepo-db, docs, pr-gate
Breaking: no

- `PR Build` into `dev` now skips install and checks when the PR changes no code, not only when it changes only docs.
  A PR touching just `scripts/*.sh`, `deploy/`, `.env.example` or rulesets ran the full job before. The new
  `CODE_PATTERN` lists what lint, types and unit tests read (source files, JSON, `.prisma`, `.snap`, `.npmrc`,
  `.github/workflows/`); the job runs only if a file matches it. A PR with an empty diff now skips too.
- PRs into `main` keep the docs-only rule (`DOCS_ONLY_PATTERN`), because the build there reads CSS, assets and more.

Migrate:
1. If `npx @kithamm/project-kit@latest update` reported `.github/workflows/pr-checks.yml` as modified locally, edit it
   by hand: replace the whole "Detect docs-only change" step (comment, `name`, `env`, `run`) with the "Detect what
   changed" step from the template that matches this project (`npx @kithamm/project-kit@latest list` names it), keeping
   any edits made to `DOCS_ONLY_PATTERN`.
2. In the same file, replace every `steps.scope.outputs.docs_only != 'true'` with `steps.scope.outputs.skip != 'true'`.
3. If the unit tests read other file types (fixtures such as `.csv` or `.sql`), add them to `CODE_PATTERN`.

Verify: `grep -c "docs_only" .github/workflows/pr-checks.yml` prints `0`, and `grep -c "Detect what changed" .github/workflows/pr-checks.yml`
prints `1`.

## 0.18.3 - 2026-10-17

Applies to: pr-gate, config
Breaking: no

- `scripts/release-check.sh` no longer counts `process.env.X` on a whole-line comment (`//`, `/*`, `*`) as a read.
  A commented-out option such as `// shadowDatabaseUrl: process.env.SHADOW_DATABASE_URL,` failed the Env vars check
  and so the `pr-main` gate.
- The `prisma.config.ts` template no longer carries the commented-out `shadowDatabaseUrl` line. Only `migrate dev`
  against hosted Postgres without CREATE DATABASE needs it.

Migrate:
1. Optional: delete the commented `// shadowDatabaseUrl: process.env.SHADOW_DATABASE_URL,` line and the two comment
   lines above it from `prisma.config.ts` (or `packages/db/prisma.config.ts`). It is project-owned, so `update` does
   not change it. Keep it if the project does use a shadow database.

Verify: `grep -c "Whole-line comments are skipped" scripts/release-check.sh` prints `1`, and `bash scripts/release-check.sh` no longer lists
`SHADOW_DATABASE_URL` under "missing from .env.example".

## 0.18.2 - 2026-10-17

Applies to: commands, pr-gate
Breaking: no

- `pr-main` now saves the release review. `claude -p` cannot write under `.claude/`, so the report was only printed
  and the gate then failed with "no .claude/reviews/release-*.md". `/release-review --stdout` prints the report
  between `<<<RELEASE_REVIEW_START>>>` and `<<<RELEASE_REVIEW_END>>>`, and `scripts/pr.sh` saves and commits it.
  Running `/release-review` yourself still writes the file.
- `pr-main` checks that the branch contains `origin/main` before running the review, so a branch that is behind
  fails at once instead of after a full review.

Superseded in part by 0.36.0: `scripts/pr.sh`, the `pr-dev` / `pr-main` aliases and the `commands` template are
retired. Skip any step or check in this entry that involves them.

Migrate: none. Both files are refreshed by `npx @kithamm/project-kit@latest update`.

Verify: `grep -c -e '--stdout' scripts/pr.sh .claude/commands/release-review.md` prints a non-zero count for both files.

## 0.18.1 - 2026-10-17

Applies to: commands, docs
Breaking: no

- `/project-kit-update` and the docs now call `npx @kithamm/project-kit@latest ...`. A bare `npx @kithamm/project-kit`
  can reuse an older copy from npx's cache, so an update could run an old CLI and install old templates (and miss new
  files such as `scripts/pr.sh`). The command also checks that `status` reports the published version.

Migrate: none. If a previous `update` reported an old version, clear the cache once and re-run:
`rm -rf ~/.npm/_npx`, then `npx @kithamm/project-kit@latest update`.

Verify: `npx @kithamm/project-kit@latest status` prints a first line naming the version from
`npm view @kithamm/project-kit version`.

## 0.18.0 - 2026-10-17

Applies to: pr-gate, docs
Breaking: no

- New `scripts/pr.sh <dev|main>`: runs the gate, then `/open-pr` only when no PR is open for the branch (`main` first runs
  and commits `/release-review`). The aliases are now one-liners, and the logic updates with `project-kit update`
  instead of living in your shell rc.
- `local-pr.sh dev --skip-checks` skips the steps for a change that cannot affect the build or tests. It still needs a
  clean, up-to-date branch, pushes and posts `local-checks`, and the PR body and status say the checks were skipped.
  Not available for `main`.

Superseded in part by 0.36.0: `scripts/pr.sh`, the `pr-dev` / `pr-main` aliases and the `commands` template are
retired. Skip any step or check in this entry that involves them.

Migrate:
1. Run `npx @kithamm/project-kit update` (installs `scripts/pr.sh`). If it reports `scripts/pr.sh` as skipped, a
   file with that name already exists: move it aside and re-run `update`.
2. Replace the `pr-dev` and `pr-main` functions in `~/.bashrc` or `~/.zshrc` with:
   `pr-dev()  { bash scripts/pr.sh dev "$@"; }` and `pr-main() { bash scripts/pr.sh main "$@"; }`, then open a new shell.

Verify: `bash -n scripts/pr.sh`; `type pr-dev` in a new shell shows `scripts/pr.sh`; `bash scripts/local-pr.sh dev --bogus`
prints a usage line that mentions `--skip-checks`.

## 0.17.1 - 2026-10-17

Applies to: pr-gate, docs
Breaking: no

- The `dev` ruleset now requires 0 approving reviews (was 1), so a solo maintainer, who cannot approve their own PR,
  is not blocked. `PR Build` and `local-checks` are still required. Raise it if the team has a second reviewer.
- The `pr-dev` / `pr-main` aliases run `/open-pr` only when no PR is open yet for the branch, so re-running the gate
  after another commit just re-tests, pushes and re-posts `local-checks`.

Superseded in part by 0.36.0: `scripts/pr.sh`, the `pr-dev` / `pr-main` aliases and the `commands` template are
retired. Skip any step or check in this entry that involves them.

Migrate:
1. Replace the `pr-dev` and `pr-main` functions in `~/.bashrc` or `~/.zshrc` with the snippet in
   `docs/project-standards.md` ("Pull request flow and CI cost").
2. If the rulesets were already applied and you want 0 approvals on `dev`: set `required_approving_review_count` to `0`
   in `.github/rulesets/protect-dev.json` (`update --force` overwrites it with the template), then run
   `bash scripts/apply-rulesets.sh`. Otherwise nothing to do.

Verify: `grep required_approving_review_count .github/rulesets/protect-dev.json` shows 0, and `type pr-dev` in a new
shell mentions `gh pr list`.

## 0.17.0 - 2026-10-17

Applies to: pr-gate, pr-checks, pr-checks-db, pr-checks-monorepo-db, push-checks, commands, docs
Breaking: yes

Local-first PR flow, to cut GitHub Actions minutes (billed per job, rounded up, summed across jobs).

- New `pr-gate` template: `scripts/local-pr.sh <dev|main>` runs the slow checks (integration tests, builds) locally,
  pushes, and posts a `local-checks` commit status only on full success. `scripts/release-check.sh` holds the release
  checks. Everything project-specific (steps, services, branch names, env-var exclusions, migrations path, deploy
  builds, audit level) is in `scripts/pr-gate.config.sh`. Also `.github/workflows/pr-guard.yml` (bot PRs get the
  status), `.github/rulesets/*.json` + `scripts/apply-rulesets.sh`, `docs/branch-protection.md` and
  `.claude/release-review-checklist.md`.
- New commands `/open-pr` and `/release-review` (the `commands` template).
- All `pr-checks*` workflows are now ONE job named `PR Build`. PRs into `dev`: install, prisma generate (db), lint,
  types, unit. PRs into `main`: also Postgres, migrations, integration tests and builds. Docs-only changes and drafts
  pass without installing; `main` accepts PRs from `dev` only. The per-app matrix, `changes` job and `Build & Test`
  job names are gone. Every workflow has `concurrency` (cancel superseded runs) and `timeout-minutes`.
- `push-checks.yml` skips while a ready PR is open for the branch.

Superseded in part by 0.36.0: `scripts/pr.sh`, the `pr-dev` / `pr-main` aliases and the `commands` template are
retired. Skip any step or check in this entry that involves them.

Migrate:
1. Run `npx @kithamm/project-kit add pr-gate`. If the project already has its own `scripts/local-pr.sh`,
   `scripts/release-check.sh`, `.claude/commands/open-pr.md` or `.claude/commands/release-review.md`, first note what
   is project-specific in them (steps, services command, env-var exclusions, `.env.example` locations, migrations
   path, deploy build names, release-review checklist items), then delete them so the kit versions install.
2. Edit `scripts/pr-gate.config.sh`: set `SERVICES_CMD` (for example `docker compose up -d --wait postgres_test`),
   `STEPS_DEV` (and `STEPS_MAIN` if it differs), and the `RELEASE_*` values. Move the project-specific items from an old
   `/release-review` Step 3 into `.claude/release-review-checklist.md`. Delete the example comment there.
3. If `.github/workflows/pr-checks.yml` or `push-checks.yml` was edited locally, `update` skips it: run
   `npx @kithamm/project-kit update --dry-run`, then re-apply your edits (`PRISMA_DIR`, node version, build-time env,
   registry lines) onto the new template, or `update --force` and re-apply them.
4. Make sure `package.json` has the scripts the steps call (`checks`, `test:silent`, `test:integration`, `build`). Unit
   tests must not need a database: CI no longer starts one for PRs into `dev`.
5. Add the aliases from `docs/project-standards.md` ("Pull request flow and CI cost") to `~/.bashrc` or `~/.zshrc`:
   `pr-dev` and `pr-main`.
6. Branch protection: run `bash scripts/apply-rulesets.sh` (needs admin rights; private repos need a paid plan), or
   edit the existing rules by hand. Required checks on `dev` and `main` become `PR Build` and `local-checks`. If a rule
   required `Build & Test` or `Build & Test (<app>)`, replace it with `PR Build`. Disable admin bypass.
7. If the project uses Dependabot or Renovate and private packages, add `GH_PACKAGES_TOKEN` as a Dependabot secret too.

Verify: `bash -n scripts/local-pr.sh scripts/release-check.sh scripts/pr-gate.config.sh`;
`grep -c "name: PR Build" .github/workflows/pr-checks.yml` prints at least 1 and
`grep -c "matrix" .github/workflows/pr-checks.yml` prints 0; `bash scripts/release-check.sh` runs (a failing check is a
finding, not a broken script); on a feature branch `bash scripts/local-pr.sh dev` ends with
`Recorded local-checks status`.

## 0.16.7 - 2026-10-16

Applies to: server, docs
Breaking: no

Reverts 0.16.6: `env_production` is correct and goes back into the PM2 ecosystem example and project standards. It
is only applied when PM2 is started with `--env production`, so the ecosystem must always be started that way (the
deploy script already does). The example now says so.

Migrate:
1. If you applied the 0.16.6 migration, in the PM2 ecosystem file on each server (for example
   `/root/ecosystem.config.js`) move the app variables (everything except `NODE_ENV`, `HOSTNAME`, `PORT`) from each
   app's `env` block back into an `env_production` block. If you did not apply it, nothing to do.
2. Apply it: `pm2 restart /root/ecosystem.config.js --only <name> --env production --update-env`, then `pm2 save`.
   Always pass `--env production` when starting or restarting from this file.

Verify: `grep -n env_production /root/ecosystem.config.js` on the server shows a block for each app, and
`pm2 env <id>` shows the app's variables (for example `DATABASE_URL`).

## 0.16.6 - 2026-10-16

Applies to: server, docs
Breaking: no

SUPERSEDED by 0.16.7: do not apply this entry; `env_production` was correct.

The PM2 ecosystem example and project standards put app variables in `env_production`. That does not work here: the
variables never reach the app. Every variable now goes in `env`. The deploy script's `--env production` flag is
unchanged and harmless.

Migrate:
1. In the PM2 ecosystem file on each server (for example `/root/ecosystem.config.js`), move every variable from each
   app's `env_production` block into its `env` block, then delete the empty `env_production` block.
2. Apply it: `pm2 restart /root/ecosystem.config.js --only <name> --update-env`, then `pm2 save`.

Verify: `grep -n env_production /root/ecosystem.config.js` on the server prints nothing, and
`pm2 env <id>` shows the app's variables (for example `DATABASE_URL`).

## 0.16.5 - 2026-10-16

Applies to: docs, pr-checks-monorepo-db
Breaking: no

Removed the branch protection guidance: project standards' bootstrap checklist no longer asks for protection rules,
and the workflows README lost its "Branch protection" section (protection on private repos needs a paid GitHub plan).
The `PR Build` gate job in `pr-checks-monorepo-db.yml` is unchanged; only its comment was reworded.

Migrate: none.

Verify: `grep -n 'branch protection' docs/project-standards.md` prints nothing.

## 0.16.4 - 2026-10-12

Applies to: docs
Breaking: no

Project standards §6 "Server Actions first" now prefers Server Actions for on-demand client reads (for example a
booking availability check), not only mutations and form submissions. A `route.ts` GET is allowed only where it
genuinely beats an action (rapid-fire reads, cancelling stale requests, HTTP caching). Page-render reads stay Server
Components calling the DAL, and URL search params are preferred where they fit.

Migrate: none. Optionally, in a project's `CLAUDE.md`, note any existing GET route handlers that only the app's own UI
calls and could become Server Actions.

Verify: `grep -n 'on-demand' docs/project-standards.md` shows the updated §6 text.

## 0.16.3 - 2026-10-06

Applies to: push-checks, docs
Breaking: no

Corrects 0.16.0's optional monorepo suggestion: `npm run checks -w apps --if-present` skips `packages/*`. Use
`npm run checks -w apps -w packages --if-present` instead.

Migrate (optional, monorepo only): if you applied the 0.16.0 step, change the last step of `push-checks.yml` to
`run: npm run checks -w apps -w packages --if-present`. If you skipped it, nothing to do.

Verify: `grep -n 'checks -w' .github/workflows/push-checks.yml` shows `-w apps -w packages` (or prints nothing if you
kept `npm run checks`).

## 0.16.2 - 2026-10-06

Applies to: pr-checks-monorepo-db
Breaking: no

Fixes the "Schema matches migrations" step added in 0.16.0, which failed on every run with
`unknown or unexpected option: --shadow-database-url` (Prisma 7 removed that flag). The step now applies the
migrations to an empty `ci_drift` database and diffs it against `schema.prisma` with `--from-config-datasource`.

Migrate:
1. If you applied 0.16.0 or 0.16.1 and `.github/workflows/pr-checks.yml` was not refreshed by `project-kit update`
   (modified locally), replace the "Create extra databases" and "Schema matches migrations" steps and the
   `SHADOW_DATABASE_URL` env line in the `integration` job with the versions from the new template
   (`DRIFT_DATABASE_URL`, "Create drift check database", "Schema matches migrations").

Verify: `grep -n 'shadow' .github/workflows/pr-checks.yml` prints nothing.

## 0.16.1 - 2026-10-06

Applies to: docs, app-scripts, config
Breaking: no

Standards and script docs now state explicitly that staging applies to the public app only.

- **Staging is public-app only.** `--dev` / `build:deploy:dev:server` and the `dev.` subdomain exist only for the
  project's public app: the one staging site is `dev.<publicdomain>`. There is never `dev.dashboard.<publicdomain>`
  or `dev.<anything>.<publicdomain>`, and no staging copy of any other app.
- **Monorepo `CLAUDE.md` split.** The root file holds what is shared; each app's file holds only what is specific to
  that app; `packages/db` gets one only for non-obvious rules.
- Wording-only changes to `build-standalone-deploy.sh`, `scripts/README.md` and the nginx vhost example.

Migrate:
1. In a monorepo, remove any `build:deploy:dev:server` script from every app's `package.json` except the public
   app's. Its server leftovers (`/var/www/<app>-dev`, the `<process>-dev` PM2 entry, the `dev.` nginx vhost) can be
   removed too.
2. Otherwise `npx @kithamm/project-kit update` refreshes the files; nothing else to edit.

Verify: `grep -rn 'build:deploy:dev:server' apps/*/package.json` lists only the public app.

## 0.16.0 - 2026-10-06

Applies to: pr-checks-monorepo-db, push-checks
Breaking: yes

The monorepo PR workflow now builds only the apps that changed and adds a schema drift check.

- **App matrix is generated.** A `changes` job lists the folders under `apps/`. A change under `packages/`, the root
  `package.json`/lockfile or `.github/` rebuilds every app; otherwise only apps whose own folder changed. There is no
  app list to edit any more, and an app with no changes gets no job.
- **New `PR Build` gate job.** It fails if `build` or `integration` fails (skipped jobs pass). Because per-app job
  names now depend on the diff, require this job in branch protection instead of `Build & Test (<app>)`.
- **Schema drift check.** The integration job applies every migration to an empty `ci_drift` database, then runs
  `prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --exit-code` and fails when
  `schema.prisma` changed without a matching migration. (0.16.0 shipped this with `--shadow-database-url`, which Prisma 7
  removed; the step failed on every run. Fixed in 0.16.2.)
- `push-checks.yml` now suggests `npm run checks -w apps -w packages --if-present` for monorepos, so no root `checks:static`
  script has to be maintained.

Migrate:
1. If `.github/workflows/pr-checks.yml` was skipped by `project-kit update` as modified locally, copy the new
   `pr-checks-monorepo-db.yml` over it and re-apply your own edits (`PRISMA_DIR`, build env). Remove any `matrix.app`
   list; it is generated now.
2. In GitHub Settings -> Branches, replace the required `Build & Test (<app>)` checks with `PR Build`.
3. Optional, monorepo only: in `.github/workflows/push-checks.yml` change the last step to
   `run: npm run checks -w apps -w packages --if-present` and delete the root `checks:static` script
   (`-w apps` alone would skip `packages/*`; see 0.16.3).

Verify: `grep -n 'PR Build' .github/workflows/pr-checks.yml` prints a line, and `grep -n 'matrix.app' .github/workflows/pr-checks.yml`
shows `fromJson(needs.changes.outputs.apps)`.

## 0.15.1 - 2026-10-05

Applies to: config
Breaking: no

The `.prettierignore` template now ignores everything under `docs/` (and `**/docs/`) instead of listing individual
docs files, so `prettier --check .` never trips on project docs.

Migrate: `npx @kithamm/project-kit update` refreshes `.prettierignore` if it is unedited. If it was skipped as
modified locally, replace the `docs/project-standards.md` line in `.prettierignore` with two lines, `docs/` and
`**/docs/`.

Verify: `grep -n '^docs/$' .prettierignore` prints a line.

## 0.15.0 - 2026-10-05

Applies to: app-scripts, db-scripts
Breaking: yes

The `scripts` template is split in two, a monorepo no longer has a migration script in every app, and **the scripts
are never edited any more**.

- **All config moved to `scripts/.deploy.env`.** Every project-specific value (`APP_NAME`, `REQUIRED_BUILD_ENV`,
  `LOCAL_OUTPUT`, `PM2_PROCESS`, `PM2_ECOSYSTEM`, `PM2_USE_SUDO`, `REMOTE_PATH`, `RSYNC_EXCLUDES`, `DB_NAME`, `PRISMA_DIR`,
  `REMOTE_DB_PATH`, plus the existing `BASE`, `REMOTE`, `SSH_PORT`, `KEY`, `PROD_DATABASE_URL`) is read from it. The scripts
  contain no config block, so `project-kit update` replaces them every time (no more "modified locally" skips), and
  `.deploy.env.example` documents every variable and default, so new fields show up there after an update. The
  scripts now refuse to run without `.deploy.env`.
- **app-scripts** (build + deploy): `scripts/` in a standard project, `apps/<app>/scripts/` for each monorepo app.
  `build-standalone.sh --deployable` no longer writes the migration folder.
- **db-scripts** (migrations): `scripts/` in a standard project, **`packages/db/scripts/` once** in a monorepo. New
  `_migrate.sh` packages the bundle; `PRISMA_DIR` now defaults to `"."` everywhere, never `../../packages/db`.
  `migrate-deploy.sh --package` writes the migration folder to `$BASE/$DB_NAME` for a manual upload.
- New `_common.sh` (SSH and env-file helpers) in every scripts folder. `--help` works without a `.deploy.env`.
- `init` asks first whether there is a database and whether this is a standard app or monorepo (and the app
  names), then places the scripts. `project-kit add-app-scripts <app...>` adds scripts for another monorepo app and
  tracks them. `project-kit add db-scripts --to=<dir>` places the migration script outside `scripts/`.
- `update` relabels old `scripts` entries in `.project-kit.json` as `app-scripts` (tracked where they live) and stops
  tracking any `migrate-deploy.sh`; step 4 re-adds the migration script properly.

Migrate (do the steps that apply, in order):
1. Note the values configured in each scripts folder's config blocks: `APP_NAME`, `REQUIRED_BUILD_ENV`, `DB_NAME`,
   `PRISMA_DIR`, `PM2_PROCESS`, `PM2_ECOSYSTEM`, `PM2_USE_SUDO`, `REMOTE_PATH`, `REMOTE_DB_PATH`, `RSYNC_EXCLUDES`,
   `LOCAL_OUTPUT`. Also keep the existing `.deploy.env` values.
2. Run `npx @kithamm/project-kit update --force`. This replaces the edited scripts with the config-free versions
   (the last time `--force` is needed) and writes the new `.deploy.env.example`.
3. In each scripts folder, add the noted values to `scripts/.deploy.env` (see `.deploy.env.example` for the syntax;
   defaults need not be set; arrays like `REQUIRED_BUILD_ENV=("NEXT_PUBLIC_SITE_URL")` are plain bash). App folders get
   the app values, the db folder gets `DB_NAME`, `PRISMA_DIR` (omit if `"."`), `REMOTE_DB_PATH` and `PROD_DATABASE_URL`.
   Never edit the `*.sh` files or the example for config.
4. Monorepo only: delete `migrate-deploy.sh` from every `apps/*/scripts/` folder, and remove any per-app
   `db:deploy:*` script from the app `package.json` files and the root.
5. Projects with a Prisma database: delete the old `scripts/migrate-deploy.sh` if one exists, then run
   `npx @kithamm/project-kit add db-scripts` (standard project) or
   `npx @kithamm/project-kit add db-scripts --to=packages/db/scripts` (monorepo). In a monorepo, create that folder's
   `.deploy.env` from its `.deploy.env.example` with `DB_NAME`, `REMOTE`, `SSH_PORT`, `KEY`, `PROD_DATABASE_URL` (the
   apps' `.deploy.env` files no longer need `PROD_DATABASE_URL`).
6. package.json: standard project keeps `"db:deploy:server": "bash scripts/migrate-deploy.sh"`. Monorepo: add
   `"db:deploy:server": "bash scripts/migrate-deploy.sh"` to `packages/db/package.json` and proxy it from the root
   (`npm run db:deploy:server -w packages/db`).
7. Monorepo: for an app that was added by hand and is not yet tracked, run
   `npx @kithamm/project-kit add-app-scripts <app>` (existing tracked apps are already covered).

Verify: `grep -rn '^APP_NAME=""\|^PM2_PROCESS=""\|^REMOTE=""' --include=*.sh scripts apps/*/scripts packages/db/scripts 2>/dev/null`
finds nothing; `find . -name migrate-deploy.sh -not -path "*/node_modules/*"` lists exactly one file (monorepo: under
`packages/db/scripts/`); `npx @kithamm/project-kit status` shows every scripts file as `unchanged` (none `modified`
or `missing`), grouped under `app-scripts` and `db-scripts`; `bash scripts/build-standalone.sh --help` works in each app folder.

## 0.14.0 - 2026-10-05

Applies to: all
Breaking: no

Added this changelog, `project-kit changelog` / `changelog --done`, and a `/project-kit-update` command. `update` now
records `version` and `migrated` in `.project-kit.json` and tells you when entries are pending.

Migrate: none. Run `npx @kithamm/project-kit update` (it installs `docs/project-kit-changelog.md` and, if you use the
`commands` template, `.claude/commands/project-kit-update.md`), then `npx @kithamm/project-kit changelog --done`.

Verify: `npx @kithamm/project-kit status` prints `changelog applied up to 0.14.0`.

## 0.13.0 - 2026-10-05

Applies to: app-scripts, db-scripts
Breaking: yes

- `scripts/build-standalone-deploy.sh` no longer builds, uploads or runs migrations. `--migrate` is removed (passing it
  fails with a message).
- New `scripts/migrate-deploy.sh` applies Prisma migrations to the production database on its own.
- New `--dev` flag on the deploy script: deploys to a staging copy by adding `-dev` to the remote app folder and the
  PM2 process name. The dev site shares the production database.
- Shared SSH setup moved to `open_ssh` in `scripts/_build-standalone.sh`.

Migrate:
1. Run `npx @kithamm/project-kit update` so `scripts/migrate-deploy.sh`, `scripts/_build-standalone.sh` and
   `scripts/build-standalone-deploy.sh` are refreshed. A file with local edits is skipped; reapply the changes by
   hand or use `--force`.
2. If the project uses Prisma, in package.json `scripts`: delete `build:deploy:server:migrate` (in a monorepo also the
   root proxy for it) and add `"db:deploy:server": "bash scripts/migrate-deploy.sh"`. Skip the add if there is no database.
3. Optional staging site: add `"build:deploy:dev:server": "NEXT_PUBLIC_SITE_URL=https://dev.<domain> bash scripts/build-standalone-deploy.sh --dev"`
   (use the project's own `REQUIRED_BUILD_ENV` variables). Monorepo name: `build:deploy:<app>:dev:server`. Server side:
   create `/var/www/<app>-dev`, a `<process>-dev` PM2 entry, and an nginx vhost for `dev.<domain>`.
4. Search the project for `--migrate` (docs, CI, READMEs, CLAUDE.md) and replace it with the two-step flow: run
   `npm run db:deploy:server` first, then deploy the app.

Verify: `grep -rn -- "--migrate" package.json apps/*/package.json docs 2>/dev/null` finds nothing;
`bash scripts/build-standalone-deploy.sh --help` mentions `--dev`; `scripts/migrate-deploy.sh` exists.

## 0.12.0 - 2026-10-05

Applies to: app-scripts, db-scripts
Breaking: yes

Deploy config (`BASE`, `REMOTE`, `SSH_PORT`, `KEY`, `PROD_DATABASE_URL`) moved out of the scripts into one gitignored
file, `scripts/.deploy.env`. `scripts/.deploy-secrets` is no longer read (the deploy script stops with an error if it
still exists).

Migrate:
1. Run `npx @kithamm/project-kit update` so the scripts and `scripts/.deploy.env.example` are refreshed.
2. `cp scripts/.deploy.env.example scripts/.deploy.env`, then set `BASE`, `REMOTE`, `SSH_PORT` there, copying the values
   from the old config block at the top of `scripts/build-standalone.sh` and `scripts/build-standalone-deploy.sh`.
   Move `KEY` and `PROD_DATABASE_URL` over from `scripts/.deploy-secrets`, then delete that file.
3. In `.gitignore` replace `**/scripts/.deploy-secrets` with `**/scripts/.deploy.env`.
4. Remove the now-unused values from the config blocks of the committed scripts so no host or port stays in the repo.

Verify: `git check-ignore scripts/.deploy.env` prints the path; `scripts/.deploy-secrets` does not exist;
`grep -n "REMOTE=\"." scripts/*.sh` finds nothing.
