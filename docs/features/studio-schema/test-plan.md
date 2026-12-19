Tests written up to: c875876395bb3109830ad5cb9fbbbe9c5f5fa84e

## Covered
- London wall clock to UTC (winter, summer, both 2026 clock-change days and neighbours), London date near midnight, malformed times rejected - `__tests__/unit/lib/dates/london-time.test.ts` (unit)
- Occurrence generation: 60 per template, 4 per slot, clock changes, already-started slot, exact-now, later-today, day-28 boundary, end time, order, midnight - `__tests__/unit/lib/studio/generate-sessions.test.ts` (unit)
- Template content, fill targets, regulars count, unknown slug throws - `__tests__/unit/lib/studio/template.test.ts` (unit)
- Signed-out and signed-in DAL (no database when signed out, filtering by the session's demoSessionId, after now, ordering) - `__tests__/unit/lib/dal/studio.test.ts` (unit)
- Clone creates 4/4/15/60 rows with correct times (including both clock changes), snapshot fields, unique slot+start, refusals create no rows, clone failure rolls everything back, independence, cascade delete, delete restriction, slug uniqueness, concurrent creations - `__tests__/integration/lib/studio/clone-template.test.ts` (integration)
- DAL against real rows for owner and admin, no cross-session reads, upcoming filter, signed-out view matches a fresh clone - `__tests__/integration/lib/dal/studio.test.ts` (integration)
- Seed writes no users - existing `__tests__/unit/prisma/seed.test.ts`

## Not covered
- The integration tests were written but NOT run: Docker and Postgres were not running in this environment, and the builder's migration is not yet applied. Run `npm run migrate` and the integration suite before trusting them.
- `createDemoAccount` returning the generic server error on a clone failure: the action already maps any thrown error to it (existing unit test in `__tests__/unit/app/actions/auth.test.ts`); the integration test proves the rollback and the throw.
- Seed creating no studio rows beyond the existing source check - the seed is unchanged in behaviour.

## Failing on purpose
- none

## Follow-up (round 1)
- Feedback #1: the utcHours sort in `generate-sessions.test.ts` now uses a numeric comparator. Same behaviour, no other test changes. Feedback #2 (cache on getSignedInUser) is covered by the existing `__tests__/unit/lib/dal` tests, which still pass.
