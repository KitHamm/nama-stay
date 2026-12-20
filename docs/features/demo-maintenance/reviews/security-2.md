Reviewer: security
Reviewed commit: 5fafd6b6ce256ea8370f3d0ca4fe352a9df2e1dc
Scope: re-review since 4f9af9008e4314b7259ff4768e744c842f59b473
Blocking: 0
Advisory: 0

# Security review: Demo maintenance, round 2

## Summary

This round changes `lib/demo/purge-expired-demos.ts`, its integration tests and the manual loop in
`deploy/demo-maintenance.md`, which answers Kit's two round 1 requests. The purge still takes no request input. The
only new filter, `id: { notIn: failedIds }`, is built from ids the server read itself, and every delete still
re-checks `expiresAt < cutoff`, so no caller can steer it at a live demo. The work per request has a fixed ceiling:
`PURGE_MAX_ROUNDS` (5) reads, at most `PURGE_BATCH_SIZE` (50) deletes, and a `notIn` list of at most 250 ids. Even a
caller who has the secret can't use it to hold the request open. I found nothing blocking.

## Previous findings

None: round 1 had no blocking findings.

## Findings

No findings.

## Working well

- The extra rounds can't grow without limit. `need` shrinks as deletes succeed, the loop stops when the batch is
  full or a read returns no more candidates, and failed ids only ever exclude rows. Nothing widens what can be deleted.
- The new shell loop in `deploy/demo-maintenance.md` keeps the secret in the `600` header file (`-H @file`) and stops
  on a non-2xx (`-f`), on `remaining: false` and on `deleted: 0`. A failing demo no longer makes it call the endpoint
  forever, and the logs still hold only the `demoSessionId`.
