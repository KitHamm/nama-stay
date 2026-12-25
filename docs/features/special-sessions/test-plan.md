Tests written up to: 17d4bb927f6c33dc5fb5fbb9d4e92db01ffe723d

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
- Admin session page title, badge, class and note - `__tests__/unit/app/admin/special-session-page.test.tsx` (unit)
- Seeded special's Sunday 8 to 14 days ahead for every weekday and both clock changes, its details, links and naming helpers - `__tests__/unit/lib/studio/special-sessions.test.ts`, `__tests__/unit/lib/dal/studio.test.ts` (unit)
- The seeded special in a new demo, 5 regulars and 3 spots, same signed in and out, deleted with the demo - `__tests__/integration/lib/studio/fill-plan.test.ts`, `clone-template.test.ts` (integration)
- Accessibility of the third tab, both dialogs, the timetable section and a special's booking page - `__tests__/a11y/admin.spec.ts` (a11y; 12 passed on 2026-12-25)

## Existing tests changed on purpose
The nine files in the plan's table: counts now include the special, `weeklySlot` can be null, and the a11y cancel test books a session from the week.

`__tests__/integration/app/actions/bookings.test.ts` and `booking-emails.test.ts`: their setup took any session of the demo, which could be the special; it now takes a weekly Senior Dog Gentle Stretch session. No assertion changed.

## Not covered
- Emails already sent keep their old title - stored text in the demo inbox that no code rewrites
- `?tab=specials` opening the third tab, and focus moving to the error summary or notice - not tested at this layer
- The signed-out visitor's whole journey through sign-in to the special - covered in its parts (link, return path, landing), no end-to-end journey exists
- The layout at 375px (one, two and three columns; wrapped tabs) - visual, checked only by the a11y scan

## Failing on purpose
- none
