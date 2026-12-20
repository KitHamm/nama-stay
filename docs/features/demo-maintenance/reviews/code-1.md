Reviewer: code
Reviewed commit: 4f9af9008e4314b7259ff4768e744c842f59b473
Scope: full review since 964b3818195af43c8e59b8a75298a82ff24cc94c
Blocking: 0
Advisory: 2

# Code review: demo-maintenance, round 1

## Summary

Reviewed the purge route (`app/api/maintenance/purge-demos/route.ts`), `lib/demo/purge-expired-demos.ts`, `lib/maintenance/maintenance-auth.ts`, the `proxy.ts` matcher change and the unit and integration tests. The code is small, matches the description and has no blocking problems. Two minor advisories follow.

## Findings

### [ADVISORY] Failed delete keeps `remaining: true` on every run

**File:** `lib/demo/purge-expired-demos.ts:43`
**Area:** lib/demo
**Criterion:** Bug risk
**Impact:** Tiny: documentation or one line

`remaining` is true whenever any delete failed. The description says Kit repeats the manual `curl` until `remaining` is false. A demo that fails every time (a persistent constraint error) would keep that loop from ever ending. The behaviour is defensible because the demo really is still there, but `deploy/demo-maintenance.md` should say that `remaining: true` with `deleted: 0` means "check the logs, don't loop". Alternatively, stop looping when `deleted` is 0.

### [ADVISORY] Oldest failing demos can block the batch

**File:** `lib/demo/purge-expired-demos.ts:24`
**Area:** lib/demo
**Criterion:** Bug risk
**Impact:** Small: one file

Candidates are ordered oldest first. If 50 or more old demos fail persistently, newer eligible demos are never reached. This is unrealistic with the current schema, since the cascade is proven by the integration test. It is worth knowing if the schema grows a NO ACTION relation the test doesn't populate.

## Against the description

- Purge route, POST only, bearer secret from env: met (only `POST` is exported, so other methods get 405).
- Constant-time compare, missing or short secret refuses everything, bare 401: met.
- Delete demos expired over 1 hour ago, 50 per run, oldest first, one per statement: met.
- Response `{deleted, remaining}` and one counts log line: met.
- A per-demo failure is logged with its id, the run carries on and answers 200: met.
- Database unreachable gives 500 and a log: met.
- Overlapping runs harmless, already-deleted demos not counted: met.
- Cascade proven on a fully populated demo: met (integration test).
- Sign-in and switch `LoginAttempt` rows untouched: met (tested).
- Route excluded from the proxy matcher: met (matcher test).
- `.env.example` placeholder: met.
- `deploy/` cron line, nginx block and manual curl: outside my diff scope (deploy docs are excluded); the commit `826c91a` covers them.

## Working well

- `maintenance-auth.ts` hashes both sides before `timingSafeEqual`, so there is no length leak and no length-mismatch throw.
- The expiry is re-checked inside the `deleteMany` itself, so a delete can never remove an eligible-by-race live demo, and the test suite covers the exact one-hour boundary, overlap, failure and read-failure cases.
