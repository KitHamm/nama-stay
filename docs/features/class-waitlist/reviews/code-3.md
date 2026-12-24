Reviewer: code
Reviewed commit: b10b22305b42fc2b30182bc9423c78724225814d
Scope: re-review since 9c18d1daeb8f8a5a67450e9147c22632164ebe90
Blocking: 0
Advisory: 1

# Code quality review: class waitlist, round 3

## Summary

I reviewed the work for the feedback requests: the shared `lib/bookings/booking-writes.ts` and `live-dogs.ts`, the `HeldSpotPanel`, `BookingPanel` and booking page changes, the flash nonce, the admin session page and the added tests. I found no blocking problem: the refactor keeps the lock order and behaviour, and the only change to an existing assertion is the dialog wording that request 9 asks for. The one finding is that the new wrapper on `app/book/[id]/page.tsx` takes the booking panel out of the frame's grid spacing, so "Your other dogs" sits flush against what follows it.

## Previous findings

No blocking findings in round 2.

## Resolved advisories

- A stale claim error hides a later decline failure
- The expiry job judges every session at the run's start time
- `removeDog` carries a retry outcome that can't reach it
- The held-spot filter is written out in four places
- `claimSpots` repeats `bookSession`'s booking write and confirmation
- Two race cases in the plan have no test
- The reworded `aria-disabled` comments say the same thing twice

## Findings

### [ADVISORY] The other-dogs heading has no space below it

**File:** `app/book/[id]/page.tsx:L47`
**Area:** Booking page
**Criterion:** UI consistency
**Impact:** Tiny: classes on two files, no behaviour change

The new wrapper is a plain `div`, so its children no longer get the `gap-6` of the grid in `BookPageFrame`. Preflight gives the `h2` no margin, and neither the open view's `form` nor the full view's `AlertBanner` has a top margin, so "Your other dogs" sits directly on the legend, the "You join in." banner or the "No other spots are free." banner. The full view also changes without a hold: the gaps between its banner, join form and "Other sessions" card were the grid's `gap-6` plus `mt-5`, and are now `mt-5` alone.

Keep the wrapper and give it the spacing, then drop the two `mt-5` classes in `app/book/_components/BookingPanel.tsx` (the join form and the alternatives `Card`):

```tsx
// before
<div>
// after
<div className="grid gap-5">
```

## Against the description

- Admin can cancel a booking from the admin session page (new action), whole, upcoming only: met.
- Timetable button: "Join waitlist", "On waitlist" or "Claim spot", all opening the booking page: met.
- Signed-out visitor sees "Join waitlist" and returns to the same session after sign-in; admin sees the plain button and the owner-page notice: met.
- Booking page: join checklist when full, disabled dogs say why, other sessions still listed: met.
- Booking page: held dogs first with deadline, Book and Decline; other dogs' booking or joining form below: met.
- Joining flash, My bookings Waitlist table with place or deadline, Leave and Claim spot, between Upcoming and Past only with rows: met.
- Admin cancel messages, confirm dialog naming the owner and every dog, Held figure and read-only Waitlist table: met.
- Refusals and failures ("No dog ticked", "A spot is available", "This hold has ended", "no longer", "already removed", gone or started, generic failure with the selection kept): met.
- All four ways of freeing a spot offer it to the line: met.
- Two-hour hold, or until the session starts; held spots count as taken everywhere the plan covers: met.
- Only the owner login waits; each dog takes its own place in list order; once per session: met.
- Lapsed holds can't be claimed; every session write ends them first; the 5-minute job ends them and moves the spot on: met.
- Job route with bearer secret, localhost-only path, live demos only, bounded batch; cron line in the deployment docs: met.
- Joining only when full and not started: met.
- Emails (spot held, hold lapsed, cancelled by the studio, booking confirmation on claim), one offer per owner per session per event, sent after the commit: met.
- Claim books the ticked dogs as one booking, unticked dogs keep their hold, Decline gives up all the owner's holds after asking: met.
- Admin edits keep a session with a waitlist, the duration change skips it, capacity can't go below booked plus held, edits take the session locks: met.
- Raising capacity offers each session's line its own spots; removing a dog deletes its places and passes on its hold; started sessions show nothing: met.
- Lock order (sessions, then dogs) on owner cancel and dog removal; double submits do nothing the second time: met.
- Deadlines in Europe/London with the day added when not today: met.
- Data model, unique on session and dog, no history, no backfill: met.
- DAL-gated reads and writes scoped to the demo and owner; ids only in logs: met.
- Existing UI kit, screen-reader context on repeated buttons, errors take focus, forms work without JS (Decline needs it, as the plan records): met.
- FAQ entry and the Waitlist section in `docs/data-model.md`: met.
- "Done when" items covered by integration and accessibility tests: met.
- Request 1 (show the failure of whichever action answered last, with a test): met.
- Request 2 (fresh time after each session lock in the job): met.
- Request 3 (narrow `removeDogWithRetries` and delete the unreachable branch): met.
- Request 4 (one `HELD_SPOT_WHERE` used in all four places): met.
- Request 5 (shared booking write, confirmation and live-dog lock, no behaviour change): met.
- Request 6 (race and retry tests): met. The give-up case correctly asserts that nothing was removed.
- Request 7 (tidy the `aria-disabled` comments): met.
- Request 8 (notice banner inside the page column): met.
- Request 9 (remove-dog dialog wording): met.
- Request 10 (info banner "No other spots are free." with a hold, still the focus target): met.
- Request 11 (same defect as request 1): met.
- Request 12 (second identical flash announced and shown, no body added): met.
- Request 13 (capacity message wording): met.
- Request 14 (admin waitlist status as a `Badge`): met.
- Request 15 (both table captions shown): met.
- Request 16 ("Your other dogs" heading, stable wrapper): met. Its spacing is advisory above.

## Working well

- `lockLiveDogs` and `createBooking` remove the three copies of the lock-and-load and the two copies of the write without moving either out of the caller's transaction or changing the lock order.
- The retry tests in `waitlist-offers.test.ts` wrap the real `lockSessions` to change the dog's sessions in the exact gap the retry exists for, and count the attempts.
