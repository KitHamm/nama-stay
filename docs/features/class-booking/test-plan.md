Tests written up to: 0a743c5922535ee5f74675e80d38e9be09a952ed

## Covered
- Card `flat` drops the shadow (feedback 12), default keeps it - `__tests__/unit/components/ui/Card.test.tsx` (unit). Feedback 11 (ACCOUNT_PATH) is a behaviour-neutral rename, covered by the existing action and flash tests.
- fillCount, regularsForSlot (counts, wrapping, floor of 0, throws), and the template's fill plan fits its regulars - `__tests__/unit/lib/studio/fill-plan.test.ts` (unit)
- New demo creates 12 regulars' dogs (ownerName, no login), each session's booked dogs = capacity - targetSpotsLeft (Tue Senior and Wed Calm full, Thu Puppy 1, Fri Doga 2), regular bookings have no owner login, rollback on failure, cascade on demo delete, unique (session, dog), signed-out spots equal a fresh demo's without a database read - `__tests__/integration/lib/studio/fill-plan.test.ts` (integration)
- Pure helpers: capacityHint, problemCopy, joinNames, plural, date labels, capacitySummary, cancelDialogBody, bookingStatus, pastStatus, isRecordId, parseSlotLink, bookHref, bookSlotPath, bookingFlashMessage (including tampered cookies) - `__tests__/unit/lib/bookings/*.test.ts` (unit)
- Book and Full buttons on cards, screen-reader context, Book links signed in and out - `__tests__/unit/app/timetable/_components/SessionCard.test.tsx`, `__tests__/unit/app/timetable/page.test.tsx` (unit), `__tests__/integration/app/timetable/page.test.ts` (integration)
- Booking page panel states: open (hint updates, warning with See other sessions, Doga alert, already-booked disabled), started, no dogs, full with and without alternatives, refusal alerts focused, expired link - `__tests__/unit/app/book/_components/BookingPanel.test.tsx`, `BookingSummary.test.tsx` (unit)
- Booking page and slot link: 404s, started, no dogs, full with alternatives, valid pair redirect, malformed/unknown/repeated params 404, past pair started state, owner-page gate - `__tests__/unit/app/book/page.test.tsx` (unit)
- Sign-in "Continue where you left off" and the unsafe/admin-only fallback - `__tests__/unit/app/sign-in/_components/SignInPanel.test.tsx` (unit)
- My bookings page (header, buttons, upcoming and past tables, statuses, empty state, flash shown once and tampered cookie, error boundary) and the cancel dialog (copy, keep, confirm, error, expired) - `__tests__/unit/app/account/page.test.tsx`, `__tests__/unit/app/account/_components/UpcomingBookings.test.tsx` (unit)
- bookSession and cancelBooking against the real database: auth rejections before any write, success, multi-dog, second booking by the same owner, every refusal (no dogs, too many, full, started, already booked, removed/foreign/made-up/over-10 ids, unknown or another demo's session), double submit books once, parallel bookings for the last spot book exactly one, parallel cancels, cancel scope and cutoff, failure messages, no names in logs - `__tests__/integration/app/actions/bookings.test.ts` (integration)
- Bookings DAL scoping and reads (session lookup, slot resolution per demo, dog options, alternatives limited to 3/same class/with spots/next 7 days, owner bookings split and ordered, removed dog kept on past rows) - `__tests__/integration/lib/dal/bookings.test.ts` (integration)
- Removing a dog: deleted with no bookings; upcoming rows dropped, empty booking deleted, shared booking kept; soft-deleted with past rows - `__tests__/integration/app/actions/dogs.test.ts` (integration)

## Existing tests updated (plan changes their behaviour)
- `__tests__/integration/lib/demo/starter-dogs.test.ts`: whole-table dog counts include the 12 regulars; owner-login delete leaves the regulars.
- `__tests__/integration/app/timetable/page.test.ts`: signed-out view shows the fill plan, Full matches badge and button, tests that rewrite capacity delete bookings first.
- `__tests__/integration/lib/dal/studio.test.ts`, `__tests__/integration/app/actions/dogs.test.ts`: delete bookings before deleting sessions or dogs (the Booking foreign keys are NoAction); the remove-dog failure test fails the transaction.
- `__tests__/unit/app/timetable/page.test.tsx`, `SessionCard.test.tsx`: mock getSignedInUser, read bookedDogs and slotSlug, the no-button assertion now applies without a bookHref.

## Not covered
- Accessibility of the booking page and My bookings, and the signed-in a11y spec's old "Your account" heading - needs the Playwright run in the gate (no spec asserts "Your account" in `__tests__/a11y` now).
- Real-browser focus behaviour of the native dialog and the stacked table layout - jsdom only; left to a11y/e2e.
- A Book link's accessible name in jsdom reads "BookPuppy Flow..." (no space between the label and the sr-only context in a flex link); the tests accept either. Worth a look in a browser.
- Button ignores clicks and form submits while aria-disabled, acts normally otherwise - `__tests__/unit/components/ui/Button.test.tsx` (unit)

## Failing on purpose
- none (the earlier BookingPanel selection-kept failure now passes)
