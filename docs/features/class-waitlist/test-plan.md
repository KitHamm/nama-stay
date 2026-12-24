Tests written up to: e154c208c7abad91a6abfcf4fe3921a332726aab

Shared integration helpers: `__tests__/utils/waitlist.ts`.

## Covered

- Hold deadline, settling order and limits, the owner's place - `__tests__/unit/lib/waitlist/waitlist-rules.test.ts` (unit)
- Deadline labels (today, another day, clock changes), flashes and tampered cookies, admin wording - `__tests__/unit/lib/bookings/waitlist-copy.test.ts` (unit)
- The three emails, one and several dogs - `__tests__/unit/lib/email/waitlist-emails.test.ts` (unit)
- Join, claim, decline, leave: refusals, scoping, double submits, parallel claims, held spots against booking, failed email, no names in logs - `__tests__/integration/app/actions/waitlist.test.ts` (integration)
- Offers from admin cancel, owner cancel, raised capacity and dog removal; admin cancel authorization and refusals; capacity against booked plus held; removal racing a claim - `__tests__/integration/app/actions/waitlist-offers.test.ts` (integration)
- Slot removal and edit, and duration change, with only a waitlist - `__tests__/integration/app/actions/studio/waitlist-edits.test.ts` (integration)
- The job: lapsed email, move on, started and expired skipped, batch bound, one failure, second run, claim racing the job, purge of a demo with a waitlist, each session judged at the time its lock is held (full two hours, a session started since the run's time left alone) - `__tests__/integration/lib/waitlist/expire-holds.test.ts` (integration)
- The job's route: secret, POST only, 500 - `__tests__/unit/app/api/maintenance/expire-holds.test.ts` (unit)
- Spots left and owner places in reads, My bookings data, the admin session page's table and Held count - `__tests__/integration/lib/dal/waitlist-reads.test.ts` (integration)
- Timetable buttons and names - `__tests__/unit/app/timetable/` (unit) and `__tests__/integration/app/timetable/page.test.ts` (integration)
- Booking page states, form swaps with ticks and focus, the held panel - `__tests__/unit/app/book/` (unit)
- My bookings table and Leave - `__tests__/unit/app/account/` (unit)
- Admin cancel dialog and notice - `__tests__/unit/app/admin/sessions/[id]/_components/CancelBookingButton.test.tsx` (unit)
- FAQ entry - `__tests__/unit/app/pages.test.tsx` (unit)
- Accessibility of the full booking page, My bookings with a waitlist, the admin session page and its cancel dialog, on desktop and phone (passed) - `__tests__/a11y/admin.spec.ts` (Playwright)

Existing tests changed, all listed in the plan: cancel-failed now fails `prisma.$transaction`; the Full button tests (timetable page, SessionCard, timetable integration) now expect "Join waitlist"; the FAQ has eight questions; the account and book page tests mock the new actions and reads; the two capacity refusal tests expect "spots booked or held" (feedback request 13, plan step 17).

Feedback round 1:

- 1 and 11: a failed decline after a failed claim, and the reverse, show the latest failure - `__tests__/unit/app/book/_components/HeldSpotPanel.test.tsx` (unit)
- 2 and 13: see the job and capacity lines above
- 6: `bookSession` against `cancelBooking` on a full session with a dog waiting; `removeDog` retrying after a booking or a waitlist place it missed, and giving up after three attempts - `__tests__/integration/app/actions/waitlist-offers.test.ts` (integration, a hook after the session locks makes the retry deterministic). On giving up nothing is removed (plan step 6), so that test asserts the dog and its places are all still there
- 9: the remove-dog dialog names waitlist places (the one existing assertion changed to Kit's wording) - `__tests__/unit/app/dogs/_components/DogForm.test.tsx` (unit)
- 10 and 16: the info banner with a held spot, the "Your other dogs" heading and when it is absent, the lower form not remounting when the hold goes - `__tests__/unit/app/book/` (unit)
- 12: two identical flashes have different cookie values, and the second is shown and announced again - `__tests__/unit/lib/bookings/flash.test.ts`, `__tests__/unit/app/account/page.test.tsx` (unit)
- 14 and 15: status badges and both captions visible on the admin session page - `__tests__/integration/lib/dal/waitlist-reads.test.ts` (integration)
- 3, 4, 5 and 7: refactors and comments with no behaviour change, covered by the existing tests

UX review round 3:

- The My bookings flash reaches the live region after it shows: the region is empty first, then holds the message, and a second identical flash empties it and fills it again, so there is a change to announce (request 12) - `__tests__/unit/app/account/page.test.tsx` (unit)

Feedback round 2:

- 18: with a held spot the full banner has its title and no "There are no spots left" body; without a hold the body shows - `__tests__/unit/app/book/_components/BookingPanel.test.tsx` (unit)
- 19: the held panel's button is "Claim spot" with the session's context, and "Claiming…" while pending - `__tests__/unit/app/book/` (unit). The existing queries for "Book" and one page test title changed with it (plan step 18)

## Not covered

- Where the admin notice banner sits (feedback request 8) - layout only; no unit or integration test measures it
- The spacing above and below the "Your other dogs" heading and between the panel's blocks (feedback requests 17 and 20) - layout only; the existing remount test covers the wrapper staying in place
- What a screen reader actually says for the flash - the tests check the live region's text changes; speech output is not testable here
- The forms working without JavaScript - they post to server actions; no journey runs with JavaScript off
- The cron line and the nginx localhost-only rule - deployment configuration
- A deadlock between an owner cancel and a booking, or between a booking and a dog removal, as a forced interleaving - the parallel tests cover the outcome, not every ordering

## Failing on purpose

- none
