# Class booking

## Purpose
An owner books a session for one or more of their dogs, with capacity enforcement and double-booking protection, and
sees and cancels their bookings on My bookings (feature list: `class-booking`). It also creates the studio regulars
and their bookings from the template's fill plan, so the timetable shows real almost-full and full sessions.

## Users and access
- Dog owner (OWNER login): books and cancels for their own dogs only, in their own demo session.
- Signed-out visitor: sees Book on the timetable; it leads to /sign-in with a return path and, once signed in as the
  owner, lands on the booking page for the same session in their new demo.
- Admin: opening the booking page or My bookings shows the owner-page notice, as /dogs does. No booking actions.

## Scope
### In
- Book and Full buttons on timetable session cards.
- A Book a session page.
- My bookings on /account (upcoming with Cancel, past), replacing the current "Your account" content.
- Cancelling a booking, with a confirm dialog.
- The Booking model, regulars' dogs and fill-plan bookings created with each new demo, and the same fill computed for
  the signed-out timetable.
- Removing a dog (dog-profiles) now soft-deletes it when bookings reference it and drops it from its upcoming
  bookings.
### Out
- Confirmation and cancellation emails (demo-inbox), admin views of bookings and attendance (admin-timetable),
  waitlist (v1), payments (v2), counting the owner as a spot in Doga (v2).

## User journeys

## Rules and edge cases
- **Links:** signed in, Book links to the session by id. Signed out, Book links by slot slug and start instant
  (`?slot=tue-senior&at=<ISO>`), because template sessions have no database id; after sign-in the page resolves that
  pair (unique per demo) to the visitor's own session. An unknown pair is a 404; a past one shows the started state.
- **Cutoff:** booking and cancelling are allowed until the session starts. After that it shows "This session has
  already started." and the booking moves to Past.
- **One booking, many dogs:** a booking is for one or more of the owner's dogs. A dog can be in a session only once
  (across all bookings). The owner can book more dogs into a session they already booked as a second booking; dogs
  already booked are shown disabled ("Already booked in this session").
- **Cancel is whole:** cancelling releases every dog on that booking. To drop one dog, cancel and rebook.
- **Past status:** "In progress" from start to end, then "Finished". No Attended badge (attendance is
  admin-timetable's).

## Data
- `Booking`: demo session, session, owner (the owner login, or none for a regular), with one `BookingDog` row per dog,
  unique on session and dog.
- Cancelling deletes the booking and its dog rows. No cancelled history; book/cancel loops can't grow the table.
- **Regulars and fill plan:** demo creation (same transaction) creates each template regular's dog (ownerName, no
  login) and books regulars into every session of each slot until spots left equals the slot's `targetSpotsLeft`.
  The signed-out timetable computes the same spots left from the plan in code.

## Security and privacy

## UI and content

## Design
Screens: TBD

## Done when

## Open questions
- Races: two tabs booking the last spot at once.
- Removing a dog with bookings: exact behaviour.
- Rate limits and abuse.
- Existing demos without regulars.
- Copy, errors and flash after booking/cancel (the design mentions the demo inbox).
- Design screens and differences.
