# Studio schema

## Purpose
Kit's idea (feature list, MVP): the database schema and seed for the studio: class types, the weekly schedule,
dated sessions (generated 4 weeks ahead), instructors and capacities. It is the base that public-pages, timetable,
class-booking, admin-timetable and demo-maintenance build on.

Already decided in demo-auth: studio data is copied per demo session. Creating a demo session clones a template
timetable (class types, weekly schedule, dated sessions) into it, inside the creation transaction
(`lib/demo/create-demo-session.ts`), so a visitor's admin edits and remaining spots only affect their own demo session.

## Users and access
No screens of its own.
- Signed-out visitors (through later public pages) see the template studio, read-only.
- A signed-in owner or admin sees their own demo session's studio. Reads go through the DAL, filtered by
  `session.user.demoSessionId`. Writes arrive with admin-timetable.

## Scope
### In
- Models for class types, instructors, the weekly schedule and dated sessions, with capacities.
- The template timetable, matching the design: 4 class types (Puppy Flow, Senior Dog Gentle Stretch, Anxious Dog Calm
  Class, Doga), 4 instructors, 15 weekly slots.
- Cloning the template into each new demo session.
- Generating dated sessions 4 weeks ahead.
- Read-only DAL functions for class types, instructors and upcoming sessions. They return the visitor's demo-session
  rows when signed in, and the template view when signed out, in the same shape, so consumers never branch on it.
- Updating `docs/data-model.md` and the feature list (no regeneration job in demo-maintenance).

### Out
- Dogs and bookings (dog-profiles, class-booking).
- Any UI (public-pages, timetable, admin-timetable).
- The scheduled jobs (demo-maintenance).
- Studio writes and edit rules (admin-timetable), the regulars and their bookings (class-booking), and image files
  (public-pages).
- Cancelled or one-off sessions (v1).

## User journeys
- Visitor creates a demo session from `/sign-in`: their private studio (4 class types, 4 instructors, 15 weekly slots,
  about 60 sessions over the next 28 days) is created in the same transaction. If cloning fails, nothing is created
  and the visitor sees the existing generic "something went wrong, try again" sign-in error. There is never a demo
  session without its studio.
- A later page asks the DAL for upcoming sessions: it gets those starting after now, in time order, from the
  visitor's demo session, or computed from the template if signed out.

## Rules and edge cases
- **Generation happens once, at clone.** Creating a demo session generates every occurrence of every weekly slot from
  the creation time to 28 days ahead. Slots are wall-clock times in Europe/London, stored as UTC, so they stay correct
  across clock changes. A slot whose start time has already passed today is not generated. A demo lives 24 hours, so
  it is never topped up.
- The same pure function computes the signed-out view from the template, so both views agree.
- **Sessions look lived in, but that comes later.** A fresh demo's sessions start empty here. The template also records
  the fill plan for class-booking: a target "spots left" per slot (as in the design: Tue Senior full, Wed Calm full,
  Thu Puppy 1 left, Fri Doga 2 left, and the rest partly filled), plus a list of fictional studio regulars (owner names
  and their dogs). class-booking will create those regulars (rows only, no logins) and their real bookings at clone, so
  capacity maths and the admin bookings list work the same for every booking. studio-schema creates no dog or booking
  rows.
- **A session snapshots its details.** Each dated session stores its own start and end time (UTC), capacity and
  instructor, and links to its weekly slot and class type. Editing a slot or class type later never silently moves or
  shrinks a session someone has booked. admin-timetable decides how an edit reaches future unbooked sessions, and a
  capacity can never drop below what is booked. There is at most one session per slot per start time (unique).
- demo-maintenance needs no regeneration job, only the purge. The feature list is updated to say so.

## Data
- **The template lives in code**, as one typed constant (class types, instructors, weekly slots). The seed writes no
  studio rows. Signed-out public pages render the template directly: class and instructor details, plus upcoming
  sessions computed from the weekly slots and shown at full capacity.
- **Class type:** slug, name, duration (minutes), capacity, owner-attends flag (Doga), blurb, who it is for, owner
  note, image path and image alt text.
- **Instructor:** slug, name, role, bio, image path and image alt text.
- **Weekly slot:** class type, instructor, day of week, start time (Europe/London wall clock).
- **Session:** demo session, slot, class type, instructor, start and end time (UTC), capacity.
- Slugs (`puppy-flow`, `imogen-aldous`) are unique per demo session and stable across the template and every clone.
  The design's image descriptions become the alt text. The image files themselves are added by public-pages.
- Template values come from the design: Puppy Flow (40 min, 8), Senior Dog Gentle Stretch (45, 6), Anxious Dog Calm
  Class (50, 5), Doga (60, 6, owner attends). Instructors: Imogen Aldous, Tomás Varga, Ines Okafor-Reid, Ravi Menon.
  The 15 weekly slots are as in the design. These capacities replace the project description's "8, or 6 for Doga".
- **Everything is cloned per demo session.** Class types, instructors, weekly slots and dated sessions are all rows
  with a required `demoSessionId` (`onDelete: Cascade`, indexed), copied from the template when the demo session is
  created, inside the same transaction. No studio row exists outside a demo session. That is about 80 rows per demo
  session, or about 17k at the 200 cap.

## Security and privacy
- No personal data: the studio content is fictional and identical in every clone.
- Every studio query filters by the caller's `demoSessionId`, taken from the server session and never from input. One
  demo session can never read another's rows. The signed-out path never touches the database.
- Cloning runs inside the existing creation transaction and its advisory lock, so it is covered by the cap (200 live)
  and the 5-per-hour-per-IP limit. It uses bulk inserts to keep the lock short.
- Deleting a demo session cascades to all of its studio rows.

## UI and content
None. Copy for classes and instructors is the design's text, held in the template.

## Design
Screens: None (no visible UI)
Differs from the design: nothing

## Done when
- `npm run migrate` applies cleanly, and `npm run db:seed` still creates no rows.
- Creating a demo session creates 4 class types, 4 instructors, 15 slots and every session for the next 28 days, with
  the right Europe/London times, including across a clock change (integration test).
- Two demo sessions' studios are independent: a change to one is not visible to the other, and deleting a demo
  session removes all of its studio rows.
- The signed-out DAL view matches a fresh clone's sessions in shape and times.
- The unit tests for session generation cover a clock change, a slot already past today, and the 28-day boundary.

## Open questions
