# Class timetable

## Purpose
A public weekly timetable of upcoming sessions with remaining spots (feature list: `timetable`). Visitors see what is
on in the next days, which class, when, with whom, and how full it is, so they can pick a session to book (booking
itself arrives with class-booking).

## Users and access
- Public visitor (signed out): sees the template studio's timetable, computed in code.
- Owner (signed in): sees their own demo session's sessions.
- Admin (signed in): can open `/timetable` and sees their own demo session's sessions, as a preview of the public
  site. No Timetable link is added to the admin nav. admin-timetable builds the admin's own timetable view later.
- No one can change anything here: the page is read-only.

## Scope
### In
### Out
- Booking a session (class-booking), admin timetable and attendee lists (admin-timetable), waitlist (v1).

## User journeys

## Rules and edge cases

## Data
Reads `ClassSession` through the existing `listUpcomingSessions` in `lib/dal/studio.ts`. No Booking model exists yet.
- **Spots left are a real count:** capacity minus booked dogs. Until class-booking adds bookings, that is the full
  capacity everywhere, and the page says so truthfully. No faked fill states; class-booking makes the almost-full
  and full states appear with real bookings (its fill plan). The page still handles every state (open, almost full,
  full) so class-booking only has to feed it real counts.

## Security and privacy
Read-only page. Studio reads stay behind the DAL, filtered by the server session's `demoSessionId`.

## UI and content

## Design
Screens: (to settle)
Differs from the design: (to settle)

## Done when

## Open questions
- Where do "spots left" come from before class-booking adds bookings?
- Admin access to the public timetable
- Date range (design: next seven days) vs generated 28 days
- Class filter (`?class=`), Book buttons before booking exists, nav links and the public-pages CTA swaps
- Empty, error and loading states
