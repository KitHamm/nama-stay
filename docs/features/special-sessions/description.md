# Special sessions

## Purpose
Kit's idea (feature list, v1 `special-sessions`): one-off dated sessions alongside the weekly schedule. Until now every
session comes from a weekly slot, so the studio can't put on a single extra class or a one-off event.

A special session is one dated session of an existing class type, with its own title and optional short note (such as
"Solstice Stretch", run as a Senior Dog Gentle Stretch). The class filter, class facts and booking work as for any session.

## Users and access
- **Admin** (ADMIN login): adds, edits and removes specials in their own demo session only.
- **Owner:** finds, books, waits for and cancels a place in a special exactly as for a weekly session.
- **Signed-out visitor:** sees the seeded special on the timetable.

## Scope
### In
- Adding, editing and removing specials on a new Special sessions tab.
- The Special sessions section on the public timetable, and Special badges in both week views.
- One seeded special in the template.
### Out
- Specials without a class type, repeating specials, and copying one.
- Moving or changing a booked special, and emailing owners about edits.
- Announcing specials by email, or on the home and Classes pages.
- Paging the public timetable past seven days.

## User journeys
**Owner finds a special.** The public timetable has a "Special sessions" section above the week, listing every running, upcoming
special in the 28 days, soonest first, each with its date and Book button. Specials in the next seven days also appear on
their day in the week, marked Special. With no running, upcoming specials the section isn't shown. A cancelled special
leaves the section, but still shows as Cancelled on its day in the week, in My bookings and on its old link, as any cancelled session does.

**Signed-out visitor books the seeded special.** Book goes to sign-in, then to that special in their demo. The link names
the special, not its date, so it still lands if the week rolled over in between. If the demo's admin has removed it, the
page is the usual not-found page.

**Admin adds a special.** Classes and schedule gains a third tab, Special sessions, listing the running, upcoming specials
soonest first: date and time, title, class, instructor and booked count, each linking to its session page. "Add special
session" opens the form in the dialog the other tabs use: title, note, class, instructor, date, start time, length and
capacity. Picking a class fills in its length and capacity. Saving shows a success flash, and the special appears on both
timetables. Validation errors show inline with an error summary and nothing is saved. With none, the tab shows an empty
state.

**Admin changes a special.** While it is upcoming and nobody is booked, held or waiting, every field can be edited and it can
be removed (a confirmation dialog first; the row is deleted). Once any dog is, only the title and note can be edited, and
cancelling the session is the way out.

## Rules and edge cases
- **Title:** required, 1 to 60 characters. It replaces the class type's name wherever a session is named: cards, booking page,
  My bookings, emails and admin pages. Cards, the booking page and the admin session page add a small line with the class
  type's name. Titles needn't be unique.
- **Note:** optional, up to 300 characters, plain text. Control characters are refused in both, as in the other forms.
- Emails already sent keep the title they were sent with.
- **Length and capacity** are the special's own. The form starts with the class type's values, and the admin can change
  both, within the same limits as a class type (10 to 180 minutes in steps of 5; capacity 1 to 30; ends by 23:59).
- **Class type edits** never change a special's length or capacity, and a special never blocks a class type's new capacity
  or length. Class type text (name, description, owner-attends) still shows on it as on every session.
- **Editing is checked in the write**, under the same session lock booking uses, never from the page: a booking made just
  before a save counts, so a stale form that changes the date, time, class, instructor, length or capacity is refused with
  a message and nothing changes.
- **Limits:** at most 6 running, upcoming specials per demo, checked under the studio lock so parallel adds can't pass it.
  Adding past it is refused with a message. Cancelled and started ones don't count; the existing limit of 200 cancelled
  sessions bounds the rows.
- **Dates:** the start must be in the future and inside the demo's own 28-day window, the one weekly sessions fill, and
  between 06:00 and 21:00 London time.
- **Instructor clash:** adding or editing a special is refused, naming the clash, if it would overlap any running session
  that instructor has, weekly or special. Cancelled sessions don't count; sessions that only touch (one ends as the other
  starts) don't overlap. Weekly slot edits keep their existing rule and aren't checked against specials.
- A started or cancelled special can't be edited or removed.
- **Removing a class type** is refused while a running, upcoming special uses it, as it is while a weekly slot does: "This
  class has an upcoming special session. Change, remove or cancel it first." Started and cancelled specials don't block;
  the class type is archived behind them.
- **Everything else works as for a weekly session:** booking, waitlist and holds, attendance once started, cancelling one
  booking or the whole session, removing a dog, and the demo purge. Slot edits never touch a special.
- **Other sessions of the class** on a full or cancelled booking page: specials aren't offered there, as the list shows only
  dates. A special's own page offers the class's weekly sessions.
- **Double submissions:** the form disables on submit, and a repeated add is refused by the instructor clash.
- Anywhere a special's length is shown, it is its own, not the class type's.

## Data
- A session can now exist without a weekly slot. A special stores its title, note, class type, instructor, start, end and
  capacity. Existing sessions are unchanged and need no backfill. Specials go with the demo's purge.
- **Template:** gains one special, partly filled by the regulars, copied into every new demo and shown signed out with the
  same numbers. It falls on the Sunday 8 to 14 days ahead. Existing demos aren't backfilled.
- `docs/data-model.md` is updated.

## Security and privacy
- Each action needs the ADMIN login, checked at the DAL, and is filtered by the session's `demoSessionId`. Another demo's
  special, class type or instructor behaves as missing.
- Everything is validated on the server: limits, dates, clash and whether anyone is booked are checked in the write, under
  the locks. Class type and instructor must be live ones in this demo.
- Title and note are rendered as escaped text. No new personal data; logs hold ids only. No rate limit beyond the caps.

## UI and content
- Existing UI kit only: Tabs, DataTable, Dialog, Field, Select, TextArea, ConfirmDialog, Badge, EmptyState.
- A "Special" badge marks specials on the public and admin week cards and the admin session page. It is always written, never
  colour alone.
- **Seeded special:** "The Long Lie Down", a Senior Dog Gentle Stretch with Ravi Menon, Sunday at 15:00, 90 minutes, capacity
  8, 3 spots left. Note: "Ninety minutes, of which eighty are spent lying down. Blankets are provided. Snoring is
  permitted."
- **Class filter:** the Special sessions section follows it, showing only specials of the chosen class, and no section when
  there are none. If the week is empty but a special matches, the special shows above the existing "No sessions to show"
  message. The screen reader summary counts the week's sessions, then the specials when there are any ("Showing 3 sessions
  and 1 special session for Doga").
- **Note** shows in full on the cards in the Special sessions section, on the booking page and on the admin session page.
  Week cards show only the title, class type and Special badge. Emails leave it out.

## Design
Screens: None (follows the timetable's session cards, and the Weekly schedule tab and its dialog form)
Differs from the design: nothing; the design has no special sessions.

## Done when
- Signed out, the timetable shows The Long Lie Down above the week with 3 spots left. Book leads through sign-in to its page.
- As admin, Kit adds a special for tomorrow: it shows on the admin timetable, in the section and on its day in the week with
  a Special badge. The owner books Biscuit, and the email and My bookings use its title.
- With Biscuit booked, only the title and note can be edited and it can't be removed. Cancelling it emails the owner and
  takes it out of the section. An unbooked one can be edited fully and removed.
- Changing its class type's capacity and length leaves the special's own values alone, and the class type can't be removed
  while the special is upcoming.
- A seventh special, one overlapping its instructor's session, and one in the past or beyond the window are refused.
- A booking racing an edit or removal never ends up in a changed or missing session (integration tests).
- Owners, signed-out visitors and other demos' admins can't add, edit or remove specials (integration tests).
- All the gate's checks pass.

## Open questions
- None.
