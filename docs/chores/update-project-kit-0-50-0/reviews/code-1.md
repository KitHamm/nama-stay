Reviewer: code
Reviewed commit: c40c087897c9bfd0d90b7f8a8518f98cecd819d3
Scope: full review since 961fae180cfae8a3c18652228204ccfb98b76931
Blocking: 0
Advisory: 0

# Code review: update project-kit to 0.50.0, round 1

## Summary

I reviewed the project-owned changes: `next.config.ts`, `app/api/health/route.ts`, `playwright.config.ts`, `package.json`, `lib/auth/client-ip.ts`, `__tests__/unit/lib/admin/week.test.ts` and `docs/deployment.md`. Kit-managed files were excluded. I found nothing to fix: the headers and health route match the chore and the standards, `/api/health` is public under `proxy.ts`, and the `hashIp` and `week.test.ts` changes are reflows with no change in behaviour.

## Findings

No findings.

## Against the description

- 1. Run `update`, leaving locally modified files and never using `--force`: met (`.project-kit.json` records 0.50.0).
- 2. Remove `installable` and `uploads-local`, keep `database`, `auth`, `design`, `seo`, no `private-files`: met (`options` lists exactly those four).
- 3. Four security headers in `next.config.ts`, with the `X-Robots-Tag` entry after them: met.
- 4. `app/api/health/route.ts` as written in the deployment standard, with `proxy.ts` unchanged: met (`authorized` lets the path through, as `requiredRole` and `needsAnySignIn` do not match it).
- 5. `rollback:server` script beside `build:deploy:server`: met.
- 6. `webServer` waits for "Ready in", with `url`, `reuseExistingServer` and `stdout: "ignore"` removed: met (the installed Next logs that line once the server is listening).
- 7. `HEALTH_PATH` in `scripts/.deploy.env`: not verifiable from the diff (gitignored file); ticked in the checklist and recorded in `log.md`.
- 8. `docs/deployment.md` references and server set-up: met (step numbers 11, 13 and 14 match `deploy/droplet-hardening.md`).
- 9. Kit's `scripts/pr-gate.config.sh` edit: met (`--if-present` is gone from both test steps and `STEPS_MAIN` is as given).
- 10. `changelog`, the Verify checks, then `changelog --done`: met (`migrated` is 0.50.0; `log.md` records both checks passing).
- Out of scope (TypeScript 6, ESLint 10, `§` references): respected.

## Working well

- The headers are copied from the standard's baseline and the existing `X-Robots-Tag` entry stays separate, with its comment moved alongside it.
- `built.md` names the two Prettier reflows, including the security-sensitive `hashIp` one, so they were quick to confirm.
