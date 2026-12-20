Reviewer: code
Reviewed commit: 5fafd6b6ce256ea8370f3d0ca4fe352a9df2e1dc
Scope: re-review since 4f9af9008e4314b7259ff4768e744c842f59b473
Blocking: 0
Advisory: 0

# Code review: demo-maintenance, round 2

## Summary

Re-reviewed the round 1 requests: the purge loop in `lib/demo/purge-expired-demos.ts`, its new integration tests and the manual loop in `deploy/demo-maintenance.md`. Both requests are done correctly. Failing demos are skipped within a run through `notIn`, rounds are capped, and the curl loop now ends on `deleted: 0`. I found no new problems.

## Previous findings

Round 1 had no blocking findings. Kit's two ticked requests, which came from advisories, were checked as requirements:

- Request 1 (manual loop never ends on a failing demo): **Fixed.** The loop in `deploy/demo-maintenance.md` stops on `"remaining":false` and on `"deleted":0,`. The route returns `{ deleted, remaining }` with `deleted` first, so the comma match is valid. The doc explains the failure case and where to find the logs. `remaining` stays true while a failing demo is still there.
- Request 2 (oldest failing demos block the batch): **Fixed.** Each round reads `need + 1` candidates and excludes `failedIds`. Newer demos are reached, and `PURGE_MAX_ROUNDS` bounds the run. I walked through the 60-demo case with 50 failing: round 0 fails 50, round 1 deletes 10, and the result is `deleted: 10, failed: 50, remaining: true`. When the loop hits the round cap, `remaining` stays true.

## Findings

No findings.

## Against the description

- Expired demos are purged after a grace period, oldest first, in batches: met.
- A failure on one demo does not stop the run, and each failure is logged with the demo's id: met.
- Manual catch-up purge via the route is documented and safe to run alongside cron: met.
- Kit's round 1 request 1: met.
- Kit's round 1 request 2, including integration cases and no schema change: met.

## Working well

- The `need + 1` read tells the code whether more demos remain without a second query. The delete re-checks `expiresAt`, so it can't remove a demo that has become ineligible.
- The new tests cover both the "newer demos still purged" case and the round cap. The cap test asserts the exact `findMany` call count, so it fails if the cap is removed.
