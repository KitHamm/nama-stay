Reviewer: security
Reviewed commit: c30e3b74119cff828798e34d0f30611e9134fc95
Scope: full review since d08fa21d931554f8e709c824a1dfa4930048befa
Blocking: 0
Advisory: 0

# Security review: Demo inbox, round 1

## Summary

I followed each new entry point through to the database: `/inbox` (layout and page), `/inbox/[id]` (`generateMetadata`
and page), the `markEmailRead` Server Action in `app/actions/inbox.ts`, and the post-commit sends added to `bookSession`
and `cancelBooking` in `app/actions/bookings.ts`. Each one checks the session in the DAL (`requireUser` or
`requireUserPage`) before any Prisma call. Every read and write is filtered by `session.user.demoSessionId` and never by
client input, so an owner or admin can't see or change another demo's messages, and a probed id gets the same 404 or
no-op answer. Message text is rendered only as escaped React text, logs hold ids only, and the new `next` return path
still goes through the existing `safeNextPath` checks. I found nothing blocking or advisory.

## Findings

No findings.

## Working well

- `markEmailRead` puts the demo scope and `readAt: null` inside one `updateMany`. Ownership and the already-read no-op
  are settled in the write itself, with no read-then-write gap. Bad ids, unknown ids and another demo's ids all get the
  same `ok("Nothing to mark")`, so nothing can be learned by probing. `findInboxEmail` treats a foreign id the same as a
  made-up one.
- `sendOwnerEmail` (`lib/email/send-owner-email.ts`) re-scopes the owner lookup by `demoSessionId` and catches every
  failure, logging only ids. The mailer's per-demo cap runs in one transaction under a row lock
  (`lib/email/demo-inbox-mailer.ts`), so booking and cancelling over and over can't grow storage beyond 100 rows per demo.
