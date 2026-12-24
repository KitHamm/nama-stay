Tests written up to: e5ca8ffba44c4ae1f45d995a40ea343325cc4621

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

Feedback round 1: requests 2 and 13 are built and tested. The other requests are not in the code yet, so they have no tests from this pass.

## Not covered

- The forms working without JavaScript - they post to server actions; no journey runs with JavaScript off
- The cron line and the nginx localhost-only rule - deployment configuration
- A deadlock between an owner cancel and a booking, or between a booking and a dog removal, as a forced interleaving - the parallel tests cover the outcome, not every ordering

## Failing on purpose

- none
