Reviewer: ux
Reviewed commit: c30e3b74119cff828798e34d0f30611e9134fc95
Scope: full review since d08fa21d931554f8e709c824a1dfa4930048befa
Blocking: 0
Advisory: 3

# UX review: demo-inbox, round 1

## Summary

I walked the owner and admin journeys through `app/inbox/*`, `app/actions/inbox.ts`, `app/actions/bookings.ts`, `auth.config.ts` and the nav lists. Every journey in `description.md` can be completed. The empty, error, 404 and signed-out states exist and use the copy the description gives. The mark-read write runs from an effect after load, as required. The remaining findings are polish on the error state and the list on small screens.

## Findings

### [ADVISORY] Message page > load error: no way back to the inbox

**File:** `app/inbox/error.tsx:9`
**Area:** `app/inbox` (customer and admin pages)
**Criterion:** UX
**Impact:** Tiny: one link in one file

The error boundary is shared with `/inbox/[id]`. If a message fails to load, the visitor sees "We could not load the inbox." with only "Try again". The message page's "Back to inbox" breadcrumb is gone. The nav still has Inbox, so nobody is stuck. The wording also says "inbox" when the failed page was a single message. Add a secondary "Back to inbox" link, or make the title neutral ("We could not load this page.").

### [ADVISORY] Inbox list > narrow phone: the subject and "New" badge wrap with no cap

**File:** `app/inbox/_components/MessageList.tsx:15`
**Area:** `app/inbox` (customer and admin pages)
**Criterion:** UX
**Impact:** Tiny: a class or `line-clamp`

The preview is truncated to one line, but the subject is not. A subject like "Booking confirmed: Doga Flow, Saturday at 10:00" wraps to two lines at 375px, and the badge and date then sit on further lines. It stays usable and nothing overflows. A long dog or class name could make rows tall and uneven. Consider `min-w-0` with a two-line clamp on the subject.

### [ADVISORY] Message page > opening: the read state is not reflected on the page you are on

**File:** `app/inbox/[id]/page.tsx:36`
**Area:** `app/inbox` (customer and admin pages)
**Criterion:** UX
**Impact:** None needed: informational

`MarkRead` is only rendered while `email.unread` is true. `revalidatePath(INBOX_PATH)` clears the cached list, so going back shows the badge gone. This works as designed. If the Router Cache keeps the list from before the open, a hard back navigation could briefly show "New". I could not confirm this from the code. Check it once in the browser, and only act on it if it happens.

## Journeys walked

- Owner > book a session > inbox: completes. The confirmation is saved after the commit, the existing flash shows, and Inbox is in the nav before "My account".
- Owner > open the list: completes. The info alert, newest-first list, "New" text badge, date and preview are all present, and the empty state links to the timetable.
- Owner > open a message: completes. The breadcrumb, "Demo only" alert, article labelled by the focusable h1, and escaped paragraphs are present. It is marked read after load, and the list is revalidated.
- Owner > cancel a booking: completes. The cancellation email is saved after the commit and the flash is unchanged. A mailer failure is logged and does not block the flash.
- Admin > Inbox: completes. The link is in the admin nav, the inbox is shared, and the role check allows either role.
- Signed-out visitor > /inbox or /inbox/[id]: completes. `auth.config.ts` redirects to `/sign-in` with a `next` return path and no role notice, and an expired demo goes to `?expired=1`.
- Error and 404 states: the error boundary has a working "Try again", and an unknown or other demo's id gives a 404. A failed mark-read is silent and the message stays New.

## Working well

- The mark-read write is a scoped `updateMany` on demo, id and `readAt: null`. It is idempotent and the client ignores the result, so a prefetch or a failure never shows the user anything wrong.
- The page header, alerts, empty state and breadcrumb are built from the UI kit. The breadcrumb link and list rows have 44px (min-h-11) or larger tap targets. "New" is a text badge, not colour alone.
