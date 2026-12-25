Tests written up to: d6e697c4c3b833f2ae7c46266bd51a663b0fc64d

## Covered
- All four special actions refuse signed out, owner and expired demo before any database work; another demo's special, class type or instructor behaves as missing; a weekly, made-up or malformed id is refused - `__tests__/integration/app/actions/studio/specials.test.ts` (integration)
- Adding: own length and capacity, title and note rules, field limits, ending by midnight, past start, the window's last minute and the one after, a clock change, repeated add - same file
- Limit of 6: seventh refused, cancelled and started ones not counted, parallel adds - same file
- Instructor clash (weekly and special, touching, cancelled, self, other instructor and demo); weekly slot edits not checked against specials and never touching one - same file
- Editing and removing: unbooked changes fully and is deleted; booked, held or waiting keeps everything but title and note; started and cancelled refuse all; a booking just before an edit or removal wins - same file
- Class type capacity and length edits leave specials alone and aren't blocked; removal refused with an upcoming special, archived behind a started or cancelled one - same file
- Admin reads (tab list, date range, week and session names) and the slot-or-title constraint - same file
- The title in confirmation, both cancellation, session cancelled, spot held and hold ended emails, flashes and My bookings (upcoming, waitlist, past), never the note; weekly sessions keep the class name - `__tests__/integration/app/actions/special-bookings.test.ts` (integration)
- "This session has changed." for a changed start, length, class or instructor; title-only changes still book; a booking just after an edit or removal - same file
- Specials never listed under other sessions; `/book?special=` landing, not found and signed-out return - same file
- Timetable section: order, date, note, badge, filter, hidden when empty, in the week without its note, cancelled, above both empty states, announcement, signed-out link, escaped HTML - `__tests__/unit/app/timetable/specials.test.tsx` (unit)
- Booking page heading, class, note, time and the hidden details field - `__tests__/unit/app/book/specials.test.tsx` (unit)
- Tab, empty state, add and edit form, class defaults, locked form, error summary, refusal message, pending submit, removal confirmation, admin week card - `__tests__/unit/app/admin/specials.test.tsx` (unit)
- A refused add or edit (field errors or a message) keeps the class and instructor picked, and saving again sends them; checked to fail against the form before the fix - `__tests__/unit/app/admin/specials.test.tsx` (unit)
- Refused change or removal (request 7, plan step 12): update, text update and remove each refresh `/admin/classes` when refused as gone, started or cancelled; update also when booked or on a clash, remove when booked; invalid fields and a malformed id don't - `__tests__/integration/app/actions/studio/specials.test.ts` (integration)
- In the form: gone, started or cancelled closes the dialog and shows a focused notice (no dialog open as focus moves), also when the row has already left the list; a booked save or removal keeps the dialog open with the message and switches to title and note; the next save replaces that message; a refused removal's message replaces earlier field errors - `__tests__/unit/app/admin/specials.test.tsx` (unit)
- Admin session page title, badge, class and note - `__tests__/unit/app/admin/special-session-page.test.tsx` (unit)
- Seeded special's Sunday 8 to 14 days ahead for every weekday and both clock changes, its details, links and naming helpers - `__tests__/unit/lib/studio/special-sessions.test.ts`, `__tests__/unit/lib/dal/studio.test.ts` (unit)
- The seeded special in a new demo, 5 regulars and 3 spots, same signed in and out, deleted with the demo - `__tests__/integration/lib/studio/fill-plan.test.ts`, `clone-template.test.ts` (integration)
- Accessibility of the third tab, both dialogs, the timetable section and a special's booking page - `__tests__/a11y/admin.spec.ts` (a11y; 12 passed on 2026-12-25)
- A successful change, title and note change and removal each refresh the lists, the account and both session pages (request 3) - `__tests__/integration/app/actions/studio/specials.test.ts` (integration)
- The title field's limit, the session page link on a locked special only, and the limit message at 6 upcoming but not 5 (requests 2, 8, 9) - `__tests__/unit/app/admin/specials.test.tsx` (unit)
- A refused save keeps the weekly slot form's Day, Class and Instructor, on add and edit (requests 5, 10) - `__tests__/unit/app/admin/classes/_components/SlotForm.test.tsx` (unit)
- A refused save keeps the owner-attends box, ticked or unticked, and the chosen avatar, and saving again sends them (request 14) - `__tests__/unit/app/admin/classes/_components/ClassTypeForm.test.tsx`, `__tests__/unit/app/dogs/_components/DogForm.test.tsx` (unit)
- The Special sessions heading's rule and the two-column grid (requests 11, 12) - `__tests__/unit/app/timetable/specials.test.tsx` (unit)
- The form, heading, grid, link and limit message tests above fail against the code before round 1's fixes (`a24e30b`)
- A dog saved before the page is ready (requests 15, 17, 18): no navigation and nothing in the URL, fields and avatar kept after a refused early save, a valid one adds the dog with one press - `__tests__/a11y/early-save.spec.ts` (browser; 4 passed on 2026-12-25, desktop and phone; not run against the code before the fix)
- Fields that reach the save without React having seen them typed are sent and kept as they were; after a refused removal a save shows Saving, not Removing - `__tests__/unit/app/dogs/_components/DogForm.test.tsx` (unit)
- The locked special's session page link has the 44px touch target and no underline (request 19) - `__tests__/unit/app/admin/specials.test.tsx` (unit)
- The shared no-reset helper (request 16) - through the existing refused-save tests of all four forms, unchanged

## Existing tests changed on purpose
The nine files in the plan's table: counts now include the special, `weeklySlot` can be null, and the a11y cancel test books a session from the week.

`__tests__/integration/app/actions/bookings.test.ts` and `booking-emails.test.ts`: their setup took any session of the demo, which could be the special; it now takes a weekly Senior Dog Gentle Stretch session. No assertion changed.

## Not covered
- Feedback requests 1, 6 and 13 (comment placement and formatting) - no behaviour to test; request 4 is a refactor covered by the signed-out DAL tests
- That a real browser's modal makes the page inert, and the server refresh arriving with the action's result - jsdom models neither; the tests check the dialog is closed before focus moves, and remove the row by re-rendering
- Emails already sent keep their old title - stored text in the demo inbox that no code rewrites
- `?tab=specials` opening the third tab, and focus moving to the error summary or notice - not tested at this layer
- The signed-out visitor's whole journey through sign-in to the special - covered in its parts (link, return path, landing), no end-to-end journey exists
- The layout at 375px (one, two and three columns; wrapped tabs) - visual, checked only by the a11y scan

## Failing on purpose
- none
