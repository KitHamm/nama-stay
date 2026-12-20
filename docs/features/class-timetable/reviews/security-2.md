Reviewer: security
Reviewed commit: d865cddb5d8bce1205aa479b531368f264ca8fe7
Scope: re-review since e031e2164d1b06a5fcc1e0cd0ecfe18c65b13fce
Blocking: 0
Advisory: 0

# Security review: Class timetable, round 2

## Summary

I reviewed the round 1 changes made for Kit's requests: `listClassTypes` in `lib/dal/studio.ts` is now wrapped in React `cache()`, `SPOTS_TONE` has moved to `lib/studio/timetable.ts`, `app/timetable/page.tsx` has a visually hidden live summary and a new title, and there are breakpoint and skeleton changes in `page.tsx`, `SessionCard.tsx` and `loading.tsx`. The change that matters for security is the `cache()` wrapper. React `cache()` is scoped to a single server request, and `getSignedInUser()` still runs inside the cached function, so one visitor's demo-session class types can't be served to another visitor. The live summary only shows a class name taken from the visitor's own DAL-scoped list, rendered as escaped React text. I found nothing to raise.

## Previous findings

Round 1 had no blocking findings.

## Findings

No findings.

## Working well

- `listClassTypes` keeps the session check and the `demoSessionId` filter inside the cached function, rather than caching a result shared across requests. The deduplication therefore can't cross between visitors.
- The new summary in `app/timetable/page.tsx` looks up the class name in `classTypes` using the slug that `resolveClassFilter` has already checked. A crafted `?class=` value is never echoed into the page.
