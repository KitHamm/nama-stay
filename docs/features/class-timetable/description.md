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
- A public `/timetable` page: the next seven days of sessions, grouped by day, with spots left and a class filter.
- Its loading skeleton, empty states and error handling.
- The design's timetable links in nav, footer, Home, Classes and 404 (see UI and content).
- Page metadata (title "Timetable", description) through the existing metadata helper. The site stays noindex.
### Out
- Booking a session (class-booking), admin timetable and attendee lists (admin-timetable), waitlist (v1).

## User journeys
- **Visitor (signed out):** opens Timetable from the nav, or from "View timetable" on Home or the 404 page. Sees the
  template studio's next seven days, every session at full capacity, with no database read. Picks a class in the
  filter to see only that class. If nothing matches, sees "No sessions to show" and "Show all classes".
- **From Classes:** "See sessions" on a class card opens the timetable already filtered to that class.
- **Owner or admin (signed in):** the same page, showing their own demo session's sessions, so a change an admin makes
  to their demo shows only to them.
- **Demo expired while browsing:** the page falls back to the signed-out template view (the DAL already does this).
- **Something fails:** the shared error page ("Something went wrong on our side.") with "Try again". The error is
  logged server-side and no details are shown.

## Rules and edge cases
- **Range: seven London calendar days**, today plus the next six (`Europe/London`, through `lib/dates/london-time.ts`),
  grouped by day: "Today", "Tomorrow", then weekday names, each with its date. A day with nothing on says "No
  sessions."
- **Started sessions drop off:** a session shows only if it starts after now. A session that has already started
  today is gone from the list.
- **Empty states:** a filter with no matches in the week shows the design's "No sessions to show" ("Nothing
  matches this filter in the next seven days. Try another class.") with a "Show all classes" button. A whole week
  with nothing on (possible after admin edits) shows "Nothing on in the next seven days" without the filter wording
  or button.
- **Loading:** a route `loading.tsx` with the design's week skeleton (announced as loading).
- The page renders per request, because it reads the session and the current time.
- Day boundaries and times follow London wall clock, including across a clock change.
- **Class filter:** `?class=<slug>` filters on the server. The "Class" select (All classes, then each class type in
  display order) is in a GET form with a "Show" button, so it works without JS. With JS, changing the select updates
  the URL and the results in place, keeping focus on the select, with no page jump. An unknown or missing slug
  means All classes (no error) and the select shows All classes. The slug only ever matches the visitor's own
  class types; it is never used to reach another demo session.

## Data
Reads `ClassSession` through the existing `listUpcomingSessions` in `lib/dal/studio.ts`. No Booking model exists yet.
- **Spots left are a real count:** capacity minus booked dogs. Until class-booking adds bookings, that is the full
  capacity everywhere, and the page says so truthfully. No faked fill states; class-booking makes the almost-full
  and full states appear with real bookings (its fill plan). The page still handles every state (open, almost full,
  full) so class-booking only has to feed it real counts.

## Security and privacy
Read-only page: no forms that write, no new endpoints, no personal data shown or stored. The `class` param is
validated against the visitor's own class-type slugs and never trusted otherwise. Studio reads stay behind the DAL, filtered by the server session's `demoSessionId`.

## UI and content
- **Session card:** start and end time ("09:30 – 10:10"), class name, "with <instructor>", a spots badge ("N spots
  left", "Only N left" at 2 or fewer, "Full" at 0), and an "Owner joins" badge for classes the owner attends (Doga).
  A full session uses the design's sunken card style. No Book or Full button yet: class-booking adds them.
- Each card is labelled for screen readers with its class, day and time.
- **Links added (all the design's timetable links):** "Timetable" (`/timetable`) in the guest and owner nav and drawer
  right after Classes, and in the footer Studio column after Classes (all from `lib/site/navigation.ts`). Home hero
  becomes "View timetable" (primary) and "See the classes" (secondary), as designed. The closing CTA button becomes
  "View timetable". Each Classes card gets a "See sessions" secondary button to `/timetable?class=<slug>`. The 404
  secondary button becomes "View timetable". The admin nav is unchanged.
- Copy is written for the finished studio (the design's lead "Pick a session and book your dogs in. Places are
  limited." stays), not softened to match what is built so far.

## Design
Screens: docs/design/nama-stay/01-nama-stay-sit-stay-stretch.html (the `timetable` screen, session card, legend and
week skeleton)
Differs from the design:
- No Book or Full button on cards (class-booking adds them).
- The filter has a "Show" button so it works without JS.
- A separate "Nothing on in the next seven days" state for an empty week with no filter.
- Spots are real counts: every session shows full capacity until class-booking adds bookings, so the Almost full and
  Full states are built but not seen yet.
- Errors use the shared error page, not an inline alert.

## Done when
- Signed out, `/timetable` shows today, tomorrow and five more days of the template's sessions in London time,
  without sessions that have already started.
- Picking a class (with and without JS) shows only that class. `?class=nope` shows all classes. "See sessions" on
  Classes lands on the right filter.
- Signed in, changing a session's capacity in the database changes only that demo's timetable.
- Timetable links appear in guest and owner nav, drawer and footer, and Home, Classes and 404 CTAs match the design.
- Unit and integration tests cover the day grouping across a clock change, the filter, the badge thresholds and the
  demo-session scoping. `npm run test:a11y` passes on the new page.

## Open questions
