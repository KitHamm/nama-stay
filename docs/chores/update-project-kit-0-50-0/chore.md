# Update project-kit to 0.50.0

## Why
The project is on project-kit 0.47.2. 0.48.0 splits the standards into `docs/standards/`, 0.49.0 adds the "Fix the
cause" rule, and 0.50.0 (breaking) adds security headers, a health route, release-folder deploys with rollback and a
stricter gate. Without the update the project drifts from the standards the `kit` plugin reads.

## Change
1. Run `npx @kithamm/project-kit@0.50.0 update`. `.prettierignore`, `prisma.config.ts`, `.env.example` and
   `scripts/pr-gate.config.sh` are locally modified and are skipped: leave them (never use `--force`).
2. Run `npx @kithamm/project-kit@0.50.0 remove installable uploads-local` (no service worker, no uploads). Keep
   `database`, `auth`, `design` and `seo`. No `private-files`.
3. `next.config.ts`: send the four security headers, keeping the existing `X-Robots-Tag` entry after them:

```ts
async headers() {
	return [
		{
			source: "/:path*",
			headers: [
				{ key: "Strict-Transport-Security", value: "max-age=63072000" },
				{ key: "X-Content-Type-Options", value: "nosniff" },
				{ key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
				{ key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
			],
		},
		// Every response, HTML or not, says noindex (the robots metadata only reaches HTML pages).
		{ source: "/:path*", headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }] },
	];
},
```

4. Add `app/api/health/route.ts` as written in `docs/standards/deployment.md`, "Running in production" (`prisma` from
   `@/lib/prisma`, `toError` from `@/lib/to-error`). `proxy.ts` needs no change: `/api/health` is a public path, so
   `authorized` lets it through. `instrumentation.ts` already exists.
5. `package.json`: add `"rollback:server": "bash scripts/build-standalone-deploy.sh --rollback"` beside
   `build:deploy:server`.
6. `playwright.config.ts`, in `webServer`: replace `url` and `reuseExistingServer` with `wait: { stdout: /Ready in/ }`
   and remove `stdout: "ignore"`. `scripts/a11y-server.mjs` already inherits Next's output, so it does not change.
7. `scripts/.deploy.env` (local, gitignored, not committed): add `HEALTH_PATH="/api/health"`. Change nothing else in it.
8. `docs/deployment.md`: replace `standards (§10)` with a reference to `docs/standards/deployment.md`, and bring the
   server set-up up to date: PM2 runs as the `deploy` user with `~/ecosystem.config.js`, the app's `cwd` is
   `/var/www/nama-stay/current`, the first deploy starts it, `npm run rollback:server` goes back, the `KMT_LOG_*` values
   go in `env_production`, and PM2 and the uptime check on `/api/health` follow steps 11 and 14 of
   `deploy/droplet-hardening.md`. Leave this app's database out of the nightly backup (step 13 of that guide): before
   the first deploy, add its name (the database in `PROD_DATABASE_URL`) to `SKIP_DATABASES` in
   `/etc/server-backup.env`, keeping any names already listed. Say why in the document: the demo notice promises that a
   demo's data is deleted after 24 hours, and a dump would keep it for weeks. The schema comes back from the
   migrations, and visitors create their own demos.
9. Kit edits `scripts/pr-gate.config.sh` (agents are blocked from it):
   - remove ` --if-present` from the "unit tests" and "integration tests" steps;
   - make `STEPS_MAIN`:

```bash
STEPS_MAIN=(
	"${STEPS_CHECKS[@]/--base $DEV_BRANCH/--base $MAIN_BRANCH}"
	"release checks|bash scripts/release-check.sh --build"
)
```

10. Run `npx @kithamm/project-kit@0.50.0 changelog`, then both Verify checks below, then
    `npx @kithamm/project-kit@0.50.0 changelog --done`.

Verify:
- `bash -c 'source scripts/pr-gate.config.sh; printf "%s\n" "${STEPS_MAIN[@]}"'` lists the lint and test steps before
  `release checks`.
- `grep -rnE "revalidateTag\([^,()]+\)" app lib` finds nothing (true already).
- `grep -c "standards/core.md" docs/project-standards.md` prints 1 or more, and `grep -c "^## Fix the cause"
  docs/standards/core.md` prints 1.

Not needed here: `add a11y` (the project has its own check), `test-results/` in `.gitignore` (already there),
`PM2_USE_SUDO` (Nama-Stay is not deployed yet).

Out of scope: the major versions the stack table now names (TypeScript 6, ESLint 10) get chores of their own, and
`§` references in code comments and in finished feature documents stay as they are.

## Exceptions
- `config scripts/check-ui-tokens.mjs`: `update` rewrites it (a comment and a message now name `docs/standards/ui.md`).
- `config scripts/pr-gate.config.sh`: step 9, required by the 0.50.0 changelog.
- `config playwright.config.ts`: step 6, how Playwright waits for the server. No test or assertion changes.

## Risk
- The deploy scripts change the most and no check runs them. The code and security reviewers read them, and the first
  real deploy proves them.
- No test covers the headers or the health route (a chore has no test writer). After the build, `curl -I` on the app
  should show all four headers and `X-Robots-Tag`, and `/api/health` should answer `{"ok":true}`.
- `Strict-Transport-Security` holds browsers to HTTPS on `nama-stay.kitmakesthings.com` for two years once served. It
  covers that hostname only (no `includeSubDomains`, no `preload`).
- A wrong `wait` pattern would time out the accessibility check, so the gate would catch it.

## Checklist
- [x] 1. Run `update` and check the diff only touches kit-managed files
- [x] 2. Remove the `installable` and `uploads-local` options
- [x] 3. Add the security headers to `next.config.ts`
- [x] 4. Add `app/api/health/route.ts`
- [x] 5. Add the `rollback:server` script
- [x] 6. Change `webServer` in `playwright.config.ts`
- [x] 7. Add `HEALTH_PATH` to `scripts/.deploy.env`
- [x] 8. Update `docs/deployment.md`, including leaving the database out of the nightly backup
- [x] 9. Kit edits `scripts/pr-gate.config.sh`: remove `--if-present` from the test steps and set `STEPS_MAIN`
- [x] 10. Run `changelog`, the Verify checks, then `changelog --done`
