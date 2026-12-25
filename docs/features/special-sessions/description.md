# Special sessions

## Purpose
Kit's idea (feature list, v1 `special-sessions`): one-off dated sessions alongside the weekly schedule. Until now every
session comes from a weekly slot, so the studio can't put on a single extra class or a one-off event.

A special session is one dated session of an existing class type, with its own optional title and short note (such as
"Solstice Stretch", run as a Senior Dog Gentle Stretch). The class filter, class facts and booking work as for any session.

## Users and access

## Scope
### In
### Out

## User journeys
**Owner finds a special.** The public timetable has a "Special sessions" section above the week, listing every running, upcoming
special in the 28 days, soonest first, each with its date and Book button. Specials in the next seven days also appear on
their day in the week, marked Special. With no running, upcoming specials the section isn't shown. A cancelled special leaves the section, but still shows as
Cancelled on its day in the week, in My bookings and on its old link, as any cancelled session does.

**Signed-out visitor books the seeded special.** Book goes to sign-in, then to that special in their demo. The link names
the special, not its date, so it still lands if the week rolled over in between. If the demo's admin has removed it, the
page is the usual not-found page.

**Admin changes a special.** While it is upcoming and nobody is booked, held or waiting, every field can be edited and it can
be removed (a confirmation dialog first; the row is deleted). Once any dog is, only the title and note can be edited, and
cancelling the session is the way out.

## Rules and edge cases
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
- Anywhere a special's length is shown, it is its own, not the class type's.

## Data
- **Template:** gains one special, partly filled by the regulars, copied into every new demo and shown signed out with the
  same numbers. It falls on the Sunday 8 to 14 days ahead at a time its instructor is free. Existing demos aren't
  backfilled.

## Security and privacy

## UI and content

## Design

## Done when

## Open questions
- Is the title required? How long can the title and note be, and where does each show (cards, booking page, emails)?
- Does the timetable's class filter also filter the Special sessions section?
- Does removing a class type wait for its upcoming special sessions?
- What is the seeded special called, and what does its note say?
- Where does the admin add one, and how is it marked on the timetables?
