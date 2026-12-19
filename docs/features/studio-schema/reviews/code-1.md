Reviewer: code
Reviewed commit: a198127466bfe277f71b9d46ca086b3db0695f39
Scope: full review since 1a3525e1e3009f5d4c2e08d817967a2cb4d19968
Blocking: 0
Advisory: 2

# Code review: studio-schema, round 1

## Summary

Reviewed the Prisma schema and migration, the London time helper, the template, session generation, the clone inside `createDemoSession`, the studio DAL and their tests. The code follows the plan closely and I found no bugs. The 28-day window logic in `lib/studio/generate-sessions.ts` and the two-pass offset conversion in `lib/dates/london-time.ts` are correct. The clone runs in the existing transaction, so a failure rolls back the demo session. Both advisories are minor.

## Findings

### [ADVISORY] Date-crossing generation tests only use `.sort()` on numbers

**File:** `__tests__/unit/lib/studio/generate-sessions.test.ts:L41`
**Area:** tooling (tests)
**Criterion:** Tests
**Impact:** Tiny: one line, no behaviour change

`[...utcHours].sort()` compares numbers as strings. It works for `[8, 9]` but would give a wrong order for mixed digit counts. Use `.sort((a, b) => a - b)`.

### [ADVISORY] Signed-in DAL reads repeat the session lookup per call

**File:** `lib/dal/studio.ts:L20`
**Area:** lib/dal
**Criterion:** Performance
**Impact:** Small: one file

Each of the three reads calls `getSignedInUser()`. A page that calls all three will do the lookup three times unless `getSignedInUser` is wrapped in React `cache` (I did not confirm it is). If it is not, wrap it, or have the later page-level consumers share one user lookup.

## Against the description

- Models for class types, instructors, weekly slots and sessions with capacities: met.
- Template (4 class types, 4 instructors, 15 slots) matching the design: met.
- Cloning into each demo session in the creation transaction: met (`lib/demo/create-demo-session.ts`).
- Generation 28 days ahead, with London wall-clock times stored as UTC, a past slot skipped and 60 sessions: met.
- Read-only DAL, same shape signed in and signed out, filtered by the session's `demoSessionId`: met.
- Fill plan and regulars recorded in the template, no dog or booking rows: met.
- Sessions snapshot their times, capacity and instructor; unique on slot and start: met.
- Seed writes no rows: met.
- Cascade delete of a demo session's studio rows (`ON DELETE CASCADE`, with `NO ACTION` on the others): met in the migration SQL.
- Docs updates (`docs/data-model.md` and the feature list): not reviewed, out of scope for this reviewer.
- Tests for generation across a clock change, a past slot and the 28-day boundary: met.

## Working well

- A single pure `generateOccurrences` serves both the clone and the signed-out DAL, so the two views cannot drift apart.
- The clone matches rows back by slug and not by position, and each model gets one bulk insert.
