Tests written up to: e7d15465699c163a2715b909fa75abc4d335dff1

## Covered
- Eligibility (live, expired 30 min, expired 2 h; exact 1 h boundary not purged) - `__tests__/integration/lib/demo/purge-expired-demos.test.ts` (integration)
- Full cascade on a fully populated demo (template clone, dogs, bookings, owner booking, inbox, contact attempts); kept demos unchanged - same file (integration)
- Sign-in and switch LoginAttempt rows untouched - same file (integration)
- Batch of 50 oldest first, remaining true/false, exactly 50, none eligible - same file (integration)
- Overlapping runs delete each demo once, no error logged - same file (integration)
- One failed delete: logged with id, others deleted, remaining true; read failure throws - same file (integration)
- Feedback #2: 50 persistently failing oldest demos, newer ones still deleted, remaining true; rounds cap stops at PURGE_MAX_ROUNDS reads - same file (integration)
- Log line with deleted, failed, remaining and no visitor data - same file (integration)
- Route against the real database, 401 cases delete nothing, 500 on unreachable db, 200 with one failure - `__tests__/integration/app/api/maintenance/purge-demos.test.ts` (integration)
- Route auth cases, bare 401 identical across reasons, response shape, POST-only export, 500, secret never logged - `__tests__/unit/app/api/maintenance/purge-demos.test.ts` (unit)
- Constant-time bearer check: prefix, wrong, unset, under 32 characters - `__tests__/unit/lib/maintenance/maintenance-auth.test.ts` (unit)
- Proxy matcher excludes the purge route, still matches pages - `__tests__/unit/app/api/maintenance/proxy-matcher.test.ts` (unit)

## Not covered
- nginx localhost-only block and the cron line - deployment config, not testable here.
- Actual 405 for GET - Next.js behaviour; the test proves the module exports POST only.

## Failing on purpose
- none
