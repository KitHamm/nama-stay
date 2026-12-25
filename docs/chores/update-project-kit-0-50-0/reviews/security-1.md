Reviewer: security
Reviewed commit: c40c087897c9bfd0d90b7f8a8518f98cecd819d3
Scope: full review since 961fae180cfae8a3c18652228204ccfb98b76931
Blocking: 1
Advisory: 0

# Security review: update project-kit to 0.50.0, round 1

## Summary

I reviewed `next.config.ts`, `app/api/health/route.ts`, `lib/auth/client-ip.ts`, `playwright.config.ts`, `package.json`
and the server set-up in `docs/deployment.md`, and followed the health route through `proxy.ts` and `auth.config.ts`.
The code changes are sound. The finding that matters is in `docs/deployment.md`: the new nightly backup step would keep
visitors' data for weeks after the site says it is deleted. The kit-managed deploy scripts and
`scripts/pr-gate.config.sh` are in the exclusions I was given, so I did not review them, although the chore's Risk
section expects reviewers to read the deploy scripts.

## Findings

### [BLOCKING] The nightly backup keeps demo data for weeks after the site says it is deleted

**File:** `docs/deployment.md:L35`
**Reason:** UK GDPR storage limitation and transparency. It contradicts `app/demo-notice/page.tsx:L40` ("All of a demo's data is deleted 24 hours after the demo is created"), the retention policy in `docs/features/demo-maintenance/description.md` and the promise in `docs/features/contact-form/description.md`. It comes from step 8 of `chore.md`.

The new step 8 sends Kit to the nightly backup in `deploy/droplet-hardening.md`, step 13. That backup includes every
database unless it is named in `SKIP_DATABASES`. By default it keeps dumps for 14 days on the server, and for 60 days
off the server once `OFFSITE` is set (`deploy/server-backup.env.example`).

The concrete failure: a visitor sends the contact form with their real name, email address and message, which the
contact-form description accepts may happen. The purge deletes the `DemoEmail` row after a day, but any dump taken
meanwhile still holds it, along with the demo's IP hash. Anyone who gets a dump or the off-site bucket can read
messages the visitor was told were gone. The app isn't deployed yet, so no data is affected so far, but following this
document as written creates the problem.

Everything in this database is throwaway demo data that visitors recreate in one click, so a backup has little to
offer. The simplest fix is to leave the database out. The alternative, keeping the backup and stating its retention in
the demo notice, changes the agreed policy and would need Kit's decision.

**Suggested fix:**

```md
<!-- before -->
8. The health check and the nightly backup: the DigitalOcean uptime check on `/api/health` and the nightly backup are
   steps 14 and 13 of `deploy/droplet-hardening.md`.

<!-- after -->
8. The uptime check: add the DigitalOcean check on `/api/health` (step 14 of `deploy/droplet-hardening.md`).
9. Leave this database out of the nightly backup (step 13), before the first deploy: add its name to `SKIP_DATABASES` in
   `/etc/server-backup.env`. The demo notice promises that a demo's data is deleted after 24 hours, and a dump would keep
   it for weeks. The schema comes back from the migrations and visitors create their own demos.
```

Update step 8 of `chore.md` to match, so the plan and the document agree.

## Working well

- `app/api/health/route.ts` returns only `ok` and a status code. The database error goes to the log, never to the
  caller, and the query is a constant with no user input.
- The `hashIp` change in `lib/auth/client-ip.ts` is a line reflow only: same key, same `ip:` prefix, same bucket and same
  digest, so existing throttle records still match.
- The four security headers cover every path, and the `X-Robots-Tag` entry is kept.
