Tests written up to: 415d91233f0ab3affca929518dc990abd6a34e9e

## Covered
- The cancel: what it writes and keeps, waitlist deleted, nothing offered on, full, empty and archived-slot sessions, ids only in logs - `__tests__/integration/app/actions/studio/sessions.test.ts` (integration)
- Refusals (started, already cancelled, 200 limit per demo, waited past the start, unknown or other demo's id, database failure part way) and authorization (signed out, owner, expired demo, other demo's admin) - same file (integration)
- The owner's email: exact wording for booked, waiting, held and all together; none for regulars or an empty session; a failed send - same file (integration), `__tests__/unit/lib/admin/cancel-session-rules.test.ts` (unit)
- Races: booking and joining against the cancel, two cancels at once, two cancels at the limit - `sessions.test.ts` (integration)
- Stale book, join, claim, decline, owner cancel, studio cancel and attendance are refused; hold job ignores it; removing a dog - `__tests__/integration/app/actions/studio/cancelled-sessions.test.ts` (integration)
- Slot edits, moves and removal, class type capacity, duration and name edits, flash counts - same file (integration)
- DAL reads: timetable (signed in and out), booking page, alternatives, slot link, My bookings, admin session and week - same file (integration)
- Admin session page (button only when upcoming and running, dialog counts, read-only cancelled page) and week card - `__tests__/integration/app/admin/pages.test.ts` (integration)
- Dialog wording, `keptBySlotEdit`, booking status, problem and flash copy - `__tests__/unit/lib/admin/cancel-session-rules.test.ts` (unit)
- Cancel session button, placed notice with focus, week card component - `__tests__/unit/app/admin/cancel-session.test.tsx` (unit)
- Booking page of a cancelled session, and stale Confirm booking, Join waitlist and Claim spot - `__tests__/unit/app/book/cancelled.test.tsx` (unit)
- My bookings rows and the timetable card - `__tests__/unit/app/account/cancelled.test.tsx` (unit)
- Axe at desktop and 375px on the dialog, cancelled admin page, week view, timetable, My bookings and booking page, with the message keeping focus after the page re-renders - `__tests__/a11y/admin.spec.ts` (e2e)
- One banner right after cancelling (feedback.md request 5): the cancelled banner is left out while "Session cancelled." shows and keeps focus, and shows with no notice, an error notice or another success notice - `__tests__/unit/app/admin/cancel-session.test.tsx` (unit); after the cancel and again after a reload - `__tests__/a11y/admin.spec.ts` (e2e)
- Feedback requests 3, 4 and 8: the class name and badges in one wrapping element with a gap, and a cancelled row's Actions reading muted, visible "No actions" - `__tests__/unit/app/account/cancelled.test.tsx` (unit)
- Feedback requests 6 and 7: the cancelled week card is sunken, and its badge is muted rather than warning - `__tests__/unit/app/admin/cancel-session.test.tsx` (unit)
- Feedback request 2: `splitForSlotEdit` - `__tests__/unit/lib/admin/cancel-session-rules.test.ts` (unit); its unchanged behaviour in the slot actions - `cancelled-sessions.test.ts` (integration)
- Feedback request 1 changes a comment only, so it has no test.

## Changed existing test
- `__tests__/unit/app/account/cancelled.test.tsx`: the cancelled row expected a hidden "None". Requests 4 and 8 replace it with visible "No actions".
- `__tests__/a11y/admin.spec.ts`: the cancel journey expected "This session was cancelled." right after the cancel. Request 5 (plan step 12) changes that; it now expects the banner only after a reload.
- `__tests__/integration/app/admin/pages.test.ts`: "shows the no-attendees empty state with the buttons absent" is now "... with only Cancel session to press". Plan step 10 adds that button to every upcoming running session.

## Not covered
- How the Class cell and the week card look at phone and desktop widths - only the classes are checked in jsdom; there is no visual test.
- A signed-out visitor following a slot link through sign-in to the cancelled notice - the sign-in return path is already tested and does not change; the slot lookup and the notice are covered separately.

## Failing on purpose
- none
