Reviewer: security
Reviewed commit: a198127466bfe277f71b9d46ca086b3db0695f39
Scope: full review since 1a3525e1e3009f5d4c2e08d817967a2cb4d19968
Blocking: 0
Advisory: 0

# Security review: Studio schema, round 1

## Summary

I reviewed the four new models and their migration (`prisma/schema.prisma`,
`prisma/migrations/20261219094617_studio_schema/migration.sql`), the clone in `lib/studio/clone-template.ts` and its
call from `lib/demo/create-demo-session.ts`, the pure helpers (`lib/studio/template.ts`,
`lib/studio/generate-sessions.ts`, `lib/dates/london-time.ts`) and the new reads in `lib/dal/studio.ts`. The diff adds
no route, page, Server Action or webhook. The demo session id for every studio query comes from the server session
(`getSignedInUser()`), never from input. An expired demo has no `session.user` (`auth.config.ts` returns only
`demoExpired`), so it falls back to the template. I found no way to read or change another demo session's rows.

## Findings

No findings.

## Working well

- `lib/dal/studio.ts` scopes every Prisma read with `where: { demoSessionId: user.demoSessionId }` and an explicit
  `select`, so nested relations (`classType`, `instructor`) can only expose display fields. The signed-out path never
  touches the database, so anonymous visitors can't use these reads to put load on Postgres.
- The clone runs inside the existing locked creation transaction (`create-demo-session.ts:83`), so the 200-live cap
  and the 5-per-hour-per-IP limit cover it as well. Every `demoSessionId` foreign key is `ON DELETE CASCADE`, so the
  purge removes all of a demo's studio rows. The migration touches no existing table.
