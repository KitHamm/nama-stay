# Studio schema

## Purpose
Kit's idea (feature list, MVP): the database schema and seed for the studio: class types, the weekly schedule,
dated sessions (generated 4 weeks ahead), instructors and capacities. It is the base that public-pages, timetable,
class-booking, admin-timetable and demo-maintenance build on.

Already decided in demo-auth: studio data is copied per demo session. Creating a demo session clones a template
timetable (class types, weekly schedule, dated sessions) into it, inside the creation transaction
(`lib/demo/create-demo-session.ts`), so a visitor's admin edits and remaining spots only affect their own demo session.

## Users and access
No screens of its own. Later features read and write this data through the DAL, filtered by the demo session.

## Scope
### In
- Models for class types, instructors, the weekly schedule and dated sessions, with capacities.
- The template timetable, matching the design: 4 class types (Puppy Flow, Senior Dog Gentle Stretch, Anxious Dog Calm
  Class, Doga), 4 instructors, 15 weekly slots.
- Cloning the template into each new demo session.
- Generating dated sessions 4 weeks ahead.

### Out
- Dogs and bookings (dog-profiles, class-booking).
- Any UI (public-pages, timetable, admin-timetable).
- The scheduled jobs (demo-maintenance).

## User journeys

## Rules and edge cases
- **Generation happens once, at clone.** Creating a demo session generates every occurrence of every weekly slot from
  the creation time to 28 days ahead. Slots are wall-clock times in Europe/London, stored as UTC, so they stay correct
  across clock changes. A slot whose start time has already passed today is not generated. A demo lives 24 hours, so
  it is never topped up.
- The same pure function computes the signed-out view from the template, so both views agree.
- demo-maintenance needs no regeneration job, only the purge. The feature list is updated to say so.

## Data
- **The template lives in code**, as one typed constant (class types, instructors, weekly slots). The seed writes no
  studio rows. Signed-out public pages render the template directly: class and instructor details, plus upcoming
  sessions computed from the weekly slots and shown at full capacity.
- **Everything is cloned per demo session.** Class types, instructors, weekly slots and dated sessions are all rows
  with a required `demoSessionId` (`onDelete: Cascade`, indexed), copied from the template when the demo session is
  created, inside the same transaction. No studio row exists outside a demo session. That is about 80 rows per demo
  session, or about 17k at the 200 cap.

## Security and privacy

## UI and content

## Design
Screens: None (no visible UI)
Differs from the design: nothing

## Done when

## Open questions
- Seed: what pre-filled spots (if any) so "full" and "almost full" states are visible?
- What an admin edit to the weekly schedule does to already generated sessions (rules for admin-timetable).
