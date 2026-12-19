Reviewer: code
Reviewed commit: 2796a6654bad6326a0a8a7fb5eef4d6128be71bb
Scope: re-review since f4835d830e4e1d3b2f7f5a39637b603c626acb81
Blocking: 0
Advisory: 0

# Code review: demo-inbox, round 3

## Summary

I reviewed the three code files changed since round 2: `app/inbox/error.tsx`, `proxy.ts` and `__tests__/unit/app/inbox/page.test.tsx`. Round 2 had no blocking findings, so there was nothing to re-check there. The changes answer Kit's round 2 request 9 and add a proxy fix for the stale session cookie after a role switch. Neither introduces a problem.

## Previous findings

Code review 2 had no blocking findings.

## Findings

No findings.

## Against the description

- Inbox can't load shows an error alert with "Try again" and "Back to inbox": met. The "Back to inbox" link now shows only on message pages, so on `/inbox` it no longer points at the failed page.
- Feedback 9 (no "Back to inbox" on the inbox list error): met. `error.tsx` renders the link only when `usePathname()` is not `INBOX_PATH`. The tests cover both the message page and the list.
- Feedback 8 (description records the admin banner and error copy): a docs change, outside this review's diff.
- The role switch must not bring back the old session: met. The `proxy.ts` matcher now skips requests with the `next-router-prefetch` header, so a prefetch can't re-set the old cookie. Pages and actions still check access through the DAL, so skipping the proxy on prefetches opens no authorization gap.

## Working well

- The proxy matcher change keeps the original exclusion regex and explains in a comment why prefetches are skipped.
- The error boundary tests set `usePathname` for each case and assert both the link being shown and the link being absent.
