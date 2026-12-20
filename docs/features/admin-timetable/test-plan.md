Tests written up to: 9e4a6b33709dd15278619fb87e3d36e44f3bb920

## Covered
- weekWithinRange (feedback #16): null range, week wholly before/after, clipping to range edges, full cover, session at range.last kept (end is last + 1ms) - `__tests__/unit/lib/admin/week.test.ts` (unit)
- Week maths: parseWeekKey, resolveAdminWeek (range, fallbacks, no links without sessions), weekBounds, Monday-to-Sunday grouping in London time across clock changes, labels - `__tests__/unit/lib/admin/week.test.ts` (unit)
- Class type form rules and messages (name, description, who-for, owner note, duration, capacity, control characters) - `__tests__/unit/lib/admin/class-type-form.test.ts` (unit)
- Slot form rules (day, start time bounds, class and instructor ids) - `__tests__/unit/lib/admin/slot-form.test.ts` (unit)
- Slugs, midnight rule, capacity and flash messages - `__tests__/unit/lib/admin/slug.test.ts`, `studio-rules.test.ts` (unit)
- Past-week and window occurrence generation, weekday helpers - `__tests__/unit/lib/studio/generate-past-week.test.ts`, `weekdays.test.ts` (unit)
- Attendance toggle (press shown at once, clear on second press, revert and inline error on failure, disabled with hint) - `__tests__/unit/app/admin/sessions/[id]/_components/AttendanceToggle.test.tsx` (unit)
- Week pager and session link (Past badge, n/cap booked) - `__tests__/unit/app/admin/_components/` (unit)
- Admin nav links and `currentNavHref` longest match - `__tests__/unit/lib/site/navigation.test.ts`, `__tests__/unit/components/SiteHeader.test.tsx` (unit, existing tests updated by the plan)
- Class type actions: access (no session, owner, expired) before any database work, validation, add (slug, placeholder image, position, no sessions, 12 cap, duplicate name, concurrency), edit (text, capacity to all upcoming sessions, refusal naming the session, duration only for upcoming unbooked, midnight refusal, other demo untouched, booking-lock race), remove (in use, delete, archive) - `__tests__/integration/app/actions/studio/class-types.test.ts` (integration)
- Slot actions: access, validation, add (window, today's started occurrence, demo window, cap 40, instructor clash, class and instructor scoping, concurrency), edit (regenerate unbooked, keep booked and past, collision skip, flash counts, race with a booking), remove (delete or archive, booked kept, booking during removal ends as session gone) - `__tests__/integration/app/actions/studio/slots.test.ts` (integration)
- markAttendance: access, PRESENT/ABSENT/null with marked time, before-start CONFLICT and the exact start boundary, other demo's and made-up ids NOT_FOUND, bad mark - `__tests__/integration/app/actions/attendance.test.ts` (integration)
- Admin pages: redirects for signed-out, owner and expired; week view, past marking, "None", empty state, week links and fallbacks; session page details, counts, notes, owner name, empty state, 404s; classes and schedule lists - `__tests__/integration/app/admin/pages.test.ts` (integration)
- Admin DAL scoping and fail-closed reads - `__tests__/integration/lib/dal/admin.test.ts` (integration)
- Past-week seed: 15 extra sessions, fill, four absences, upcoming unmarked, determinism, one transaction, cascade - `__tests__/integration/lib/studio/past-week.test.ts` (integration)
- Clone counts (75 sessions, 98 studio rows) and clock-change Mondays with the past Monday - `__tests__/integration/lib/studio/clone-template.test.ts` (integration, updated by the plan)
- Public Classes page: new class, empty who-for hides "For", archived hidden but its sessions stay, template for signed-out - `__tests__/integration/app/classes/page.test.ts` (integration)
- Existing integration lookups limited to upcoming sessions (past week now exists) - `__tests__/integration/lib/dal/bookings.test.ts`, `studio.test.ts`
- Accessibility (axe, phone and desktop): `/admin`, `/admin/classes` both tabs and an open dialog, a session page - `__tests__/a11y/admin.spec.ts`; `signed-in.spec.ts` link name updated

- Review round 1 (feedback 1, 4, 6, 7): total-row ceilings of 60 class types and 200 slots counting archived rows, with a message that doesn't say "Remove one" - `__tests__/integration/app/actions/studio/class-types.test.ts`, `slots.test.ts` (integration); "Full" badge - `AdminSessionLink.test.tsx` (unit); attendance save that throws reverts with inline error - `AttendanceToggle.test.tsx` (unit); removal flash copy (existing slots test updated by feedback 7) - `slots.test.ts`, `studio-rules.test.ts`

## Not covered
- Remove confirmation dialogs, dialog open/close and flash display in the browser - no e2e journey yet; only the a11y open-dialog check.
- Feedback 2, 3, 5, 8, 10, 11 (checkbox look, remove button inside the slot dialog, no-class-type message and disabled submit, submit label, hover state, error heading): no component or e2e test; left to the a11y spec.
- Client-side form behaviour of ClassTypeForm and SlotForm - left to the a11y spec and the server-side validation tests.
- A database-level partial unique index for names and clashes - out of scope in the plan.

## Failing on purpose
- none

Note: `durationMinutes` out-of-range values (e.g. 9, 181) return the same message twice in the field's error list (range and step rules both fail). The tests accept this; it is cosmetic.
