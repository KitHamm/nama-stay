Reviewer: code
Reviewed commit: c30e3b74119cff828798e34d0f30611e9134fc95
Scope: full review since d08fa21d931554f8e709c824a1dfa4930048befa
Blocking: 0
Advisory: 1

# Code quality review: demo-inbox, round 1

## Summary

Reviewed the mailer interface and demo implementation, the booking and cancel action changes, the inbox DAL and mark-read action, the /inbox pages, the proxy and DAL sign-in changes, the schema and migration, and the tests. The code follows the description and plan closely. Every read and write is scoped by `demoSessionId`, and mailer failures are caught after commit. The cap trim runs in one transaction behind a per-demo lock. I found no blocking problems. The one advisory concerns the awaited send.

## Findings

### [ADVISORY] Awaited send has no time bound

**File:** `lib/email/send-owner-email.ts:L21`
**Area:** `lib/email`, booking actions
**Criterion:** Bug risk
**Impact:** Small: one file, only matters when a real provider is added

`sendOwnerEmail` never throws, but the booking and cancel actions await it before redirecting. With the demo mailer this is one fast transaction. With a real provider (`real-email-provider`, v2), a hanging HTTP call would delay the visitor's flash indefinitely. When that provider is added, give `send` a timeout (for example `AbortSignal.timeout`) or run it with `after()`. Nothing needs to change for this feature.

## Against the description

- Mailer interface and demo implementation that saves to the demo session: met (`lib/email/message.ts`, `demo-inbox-mailer.ts`, `mailer.ts`).
- Message addressed to the studio can plug in later: met (`STUDIO_ADDRESS` and `OutgoingEmail` allow any `to`).
- Booking confirmation and cancellation emails, copy as specified: met (`booking-emails.ts`, called after commit in `app/actions/bookings.ts`).
- Send after commit, best effort, ids-only logging: met (`send-owner-email.ts`).
- Inbox page with info alert, list newest first, New badge, preview, empty and error states: met (`app/inbox/page.tsx`, `MessageList.tsx`, `error.tsx`).
- Message page with breadcrumb, alert, article labelled by the subject, 404 for an unknown or other-demo id: met (`app/inbox/[id]/page.tsx`, `EmailMessage.tsx`).
- Mark read through an explicit write after load, scoped and a no-op when already read: met (`MarkRead.tsx`, `app/actions/inbox.ts`).
- Signed-out visitors go to /sign-in with a return path: met (`auth.config.ts`, `requireUserPage(path)`, layout and page checks).
- Inbox link in the owner nav before "My account" and in the admin nav after "Studio admin": met (`lib/site/navigation.ts`).
- 100-message cap in the same transaction as the insert: met (`demo-inbox-mailer.ts`).
- Data model: required `demoSessionId`, cascade delete, index: met (`prisma/schema.prisma`, migration). The `docs/data-model.md` section is excluded from this review.
- Tests (mailer failure leaves the booking, cap after 101 sends, cross-demo 404): met. Changes to existing tests are the ones the plan lists (nav, SiteHeader `UNBUILT` pattern, landing, DAL). The `authorize.test.ts` change is formatting only.

## Working well

- The mark-read write puts the demo scope and `readAt: null` in the `updateMany` itself and gives the same answer for made-up and foreign ids, so ids can't be probed.
- The cap uses a `FOR NO KEY UPDATE` lock on the demo session row, with a comment explaining why a stronger lock isn't needed. Two concurrent sends can't both leave 101 messages.
