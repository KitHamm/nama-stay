Reviewer: security
Reviewed commit: e031e2164d1b06a5fcc1e0cd0ecfe18c65b13fce
Scope: full review since c062657b5c97f31c4183824914ef608dc56f013c
Blocking: 0
Advisory: 0

# Security review: Class timetable, round 1

## Summary

I reviewed the new read-only `/timetable` route (`app/timetable/layout.tsx`, `page.tsx`, `loading.tsx`, `_components/ClassFilter.tsx`, `_components/SessionCard.tsx`), the pure `lib/studio/timetable.ts`, the London time helpers, the new UI kit pieces and the link changes in nav, Home, Classes and 404. I traced both entry points (layout and page) to `listClassTypes` and `listUpcomingSessions` in `lib/dal/studio.ts`. That file is unchanged. Both functions call `getSignedInUser()` before any Prisma call, filter by the session's `demoSessionId` and never by input, `select` only non-personal studio fields, and return the computed template when the visitor is signed out or the demo has expired. The page writes nothing, adds no Server Actions or route handlers, shows no personal data, and the `class` param is only compared against the visitor's own slugs, so I found nothing to raise.

## Findings

No findings.

## Working well

- `resolveClassFilter` in `lib/studio/timetable.ts` accepts the `class` param only if it matches one of the visitor's own class-type slugs (trimmed, single value). That slug filters rows the DAL has already scoped in memory and never reaches a query, so a crafted `?class=` can't reach another demo session's data.
- `app/timetable/layout.tsx` passes the Client Component only `{ slug, name }` for each class type, not the whole DAL row. `timetableHref` encodes the slug with `encodeURIComponent`, and all user-visible text renders as escaped React text (no `dangerouslySetInnerHTML`).
