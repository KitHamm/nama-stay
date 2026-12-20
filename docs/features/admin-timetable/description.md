# Admin timetable

## Purpose
Kit's idea (feature list, MVP): the studio admin views and edits class types and the weekly schedule, sees bookings
per session, and views attendance. It is the "manage the timetable, see bookings per class" half of the demo
(project description), and the first feature that writes studio rows (studio-schema left "studio writes and edit
rules" to it).

## Users and access
- The demo session's ADMIN login only, for its own demo session. Owners and signed-out visitors never reach these
  pages or actions (pages redirect as `/admin` does today; actions refuse).
- The admin sees and changes only their own demo session's studio. Edits show on that demo's public pages (Classes,
  Timetable, booking) for its owner login, and never reach the template or other demos.

## Scope
### In
- **Timetable** (`/admin`): week view with booked/capacity per session, each linking to its session page.
- **Session page**: details, capacity/booked/present counts, the list of booked dogs, and attendance marking.
- **Classes and schedule** (`/admin/classes`): two tabs. Class types: list, add, edit, remove. Weekly schedule: list,
  add, edit, remove slots.
- Demo creation also generates the **past 7 days** of sessions, filled by the regulars, with attendance marked, so
  attendance can be shown straight away.
- Admin nav: Timetable, Classes and schedule, Inbox, Public site.
### Out
- Editing instructors (they stay as the template's four).
- Image upload or choice for class types.
- Cancelling a session and notifying attendees (v1 admin-cancel-session).
- One-off dated sessions (v1 special-sessions).
- Emailing owners about schedule changes (booked sessions never change, so there is nothing to tell them).
- Admin booking dogs in or removing dogs from a session.

## User journeys
**Admin views the week.** Opens `/admin` and sees the current Monday-to-Sunday week, one column per day (stacked on
a phone), each session with its time, class name, "n/cap booked" and a meter. Previous/Next week links go from the
seeded past week to the last week with generated sessions; a link is absent at either end. Past sessions are
visibly marked as past. A day with nothing shows "None". A week with no sessions at all shows an empty state.

**Admin opens a session.** Sees class name, date, start to end time and instructor; counts for Capacity, Booked
(dogs) and Present; then a table of booked dogs: owner name, dog name, breed, notes ("None" if empty), attendance.
No bookings: "No attendees. Nobody has booked this session." An unknown id, or one from another demo, is a 404.

**Admin marks attendance.** On a session that has started, presses Present or Absent for a dog. It saves at once
and the Present count updates; pressing the active choice again clears it. If the save fails, the button reverts and
an inline error says it wasn't saved. Before the session starts the buttons are shown disabled with a hint
("Attendance opens when the session starts").

**Admin edits a class type.** On the Class types tab, presses Edit on a row; a dialog opens with the form; Save
updates the row and shows a success flash. Validation errors show inline with an error summary, and nothing is
saved. If a new capacity is below the dogs already booked in any upcoming session, it is refused with an error
naming the session (for example "Fri 25 Dec, 18:00 has 5 dogs booked; capacity can't go below 5").

**Admin adds a class type.** "Add class type" opens the empty form. The new type appears in the list and on the
public Classes page (with the placeholder image), but has no sessions until a slot uses it.

**Admin removes a class type.** Allowed only when no live slot uses it; otherwise the error says to remove or change
its slots first. A confirmation dialog first. It is deleted, or archived if sessions still reference it.

**Admin adds a slot.** "Add session" on the Weekly schedule tab: day, start time, class, instructor. Saving creates
the slot and its sessions from now to the end of the 28-day window from the demo's creation. The flash says how many
sessions were created.

**Admin edits a slot.** Changing day, time, class or instructor regenerates its upcoming unbooked sessions to match;
booked and past ones keep their details. The flash says, for example, "Saved. 3 upcoming sessions updated; 1 booked
session kept its old time."

**Admin removes a slot.** Confirmation dialog, then its upcoming unbooked sessions are deleted. If booked or past
sessions remain the slot is archived instead (gone from the schedule, those sessions kept); otherwise it is deleted.
The flash says how many booked sessions were kept.

Errors loading any admin page use the existing error boundary ("Could not load ..." with Retry).

## Rules and edge cases
- **Upcoming** means starting after now. **Booked** means at least one `BookingDog` row. Past sessions are never
  changed by any edit.
- **Slot edits:** upcoming unbooked sessions of the slot are deleted and regenerated from the edited slot (same
  window: now to the demo's 28-day end). Booked sessions keep their snapshot and stay linked to the slot. A
  regenerated occurrence that would collide with a kept booked session of the same slot at the same start is skipped.
- **Class type edits:** name, description, who-for, owner note and owner-attends show everywhere at once (sessions
  link the class type). **Capacity** is applied to every upcoming session of the type, booked or not, and refused as
  a whole if it would go below the dogs booked in any of them. **Duration** changes the end of upcoming unbooked
  sessions only. Past sessions never change.
- **Races:** every edit that touches sessions takes the same session row locks booking uses, so a booking and an
  edit can't interleave: a session booked a moment before an edit counts as booked; a capacity check sees every
  committed booking.
- **Removal:** a slot's upcoming unbooked sessions are deleted; the slot is archived if any sessions remain, else
  deleted. A class type can be removed only when no live slot uses it; it is archived if sessions reference it,
  else deleted. Archived rows are hidden from the admin lists, the public Classes page and new-slot choices, but
  their kept sessions still show on the timetables, booking and bookings pages as before.
- **Limits per demo session:** at most 12 live class types and 40 live slots; adding past the cap is refused with a
  message. An instructor can't have two live slots on the same day and start time (refused naming the clash).
  Archived rows don't count.
- **Validation** (server side, with the same messages shown inline): name required, 1 to 60 characters, unique
  among live class types (case-insensitive); description 1 to 600; who-for and owner note optional, up to 600;
  duration 10 to 180 minutes in steps of 5; capacity 1 to 30; start time a valid "HH:MM" between 06:00 and 21:00;
  class and instructor must be live ones in this demo. Control characters refused as in contact-form.
- A slot whose end would pass midnight isn't possible within those bounds (21:00 + 180 min = 00:00 is the limit;
  start + duration must end by 23:59, else refused).
- **Attendance:** one mark per booked dog per session: present, absent or unmarked. Markable only once the session
  has started, and any time after, while the demo lives. Cancelling isn't possible after start, so marked dogs can't
  vanish. Marking a dog that isn't booked in that session, or a session in another demo, is refused.
- **Double submissions:** add forms disable on submit; a repeated add is caught by the unique name (class types) or
  the instructor clash rule (slots), so it can't create duplicates.
- **Past week seed:** at demo creation, each slot's occurrences in the 7 days before creation are generated, filled
  by the regulars to the fill plan, and every dog marked present except a fixed few marked absent (deterministic, from
  the template). Owner pages and the public timetable keep showing only upcoming sessions; the owner's own past
  bookings list is unaffected (regulars have no login).
- Owner-attends is display only (no extra spot), as today.

## Data
- **Attendance:** a new field on `BookingDog`: present, absent or null (unmarked), plus when it was marked. Deleted
  with the booking or demo, as today.
- **Archiving:** `archivedAt` (nullable) on `ClassType` and `WeeklySlot`. Live means not archived. Existing reads of
  class types and slots (public Classes page, booking, template clone) filter to live rows where they list them.
- **New class type:** slug generated from the name, unique in the demo (suffixed if needed), never shown; placeholder
  image path with generic alt text ("A dog stretching on a yoga mat"); position after the last.
- **Past-week seed:** demo creation generates and fills ~15 extra sessions with ~50 booked dogs, inside the existing
  creation transaction. Existing demos (24-hour lifetime) aren't backfilled; they simply have no past week.
- The template itself never changes. `docs/data-model.md` is updated (attendance, archiving, past-week seed, edit
  rules).

## Security and privacy
- Every page and action checks the ADMIN role at the DAL (`requireAdminPage` for pages, an admin check in each
  action), and every read and write filters by the session's `demoSessionId`, never by input. Ids from forms are
  looked up within the demo; a miss is "not found", never another demo's row.
- All input validated server side; the client form validation is only a convenience.
- No new personal data. The session page shows the demo owner's own name and dogs, and the fictional regulars, to the
  admin login of the same demo, which is the same visitor.
- Nothing typed is logged; failures log ids only.
- No rate limit beyond the caps: writes only touch the admin's own demo, which the caps bound, and demo creation
  is already limited.

## UI and content
- Built from the existing UI kit (buttons, fields, dialog, table-to-cards, tabs, alerts, empty state).
- Copy as in the design; admin screens carry no explanatory copy beyond errors, hints and flashes.
- Times are Europe/London; dates like "Fri 25 Dec".
- Forms open in the native dialog (bottom sheet on phones), as in the design; removal uses a confirmation dialog.
- Flash messages after save, add and remove, as on the dogs pages.

## Design
Screens: docs/design/nama-stay/01-nama-stay-sit-stay-stretch.html (SCREENS.admin Timetable, SCREENS.adminSession
session detail, SCREENS.adminClasses Classes and schedule with both tabs and the class and slot dialogs)
Differs from the design:
- Timetable is a Monday-to-Sunday week pager with Previous/Next, not the next 7 days from today, and marks past
  sessions.
- Attendance saves per click to the server and is disabled before the session starts.
- Class types get a Remove action (with confirmation) and optional who-for and owner-note fields.
- Removals and capacity edits have confirmation and refusal messages the design doesn't show.
- Loading and error states use the project's existing patterns, not the design's faked ones.

## Done when
- As admin: the week view shows this week's sessions with correct booked counts, pages back to the seeded past week
  and forward to the last generated week.
- Opening a past seeded session shows its regulars with attendance marked; changing a mark survives a reload; a
  future session's buttons are disabled.
- Adding a class type and a slot using it shows new sessions on the public timetable (as the owner) and the admin
  timetable.
- Moving a slot with one booked session moves only the unbooked ones; the owner's booking keeps its time.
- Lowering a capacity below a session's booked dogs is refused; a valid capacity shows on every upcoming session.
- Removing a slot with a booked session archives it: it leaves the schedule, the booked session stays.
- Owner and signed-out visitors get no access to any admin page or action; another demo's ids 404 (integration tests).
- Caps, clash rule and validation messages work (tests).

## Open questions
