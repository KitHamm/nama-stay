# Data model

Every visitor gets a private slice of the database: a **demo session**. Everything a visitor makes belongs to their
demo session and can only be seen through its logins.

- **`DemoSession`** owns everything a visitor makes. It holds `expiresAt` (24 hours after creation) and a keyed hash of
  the creating IP, never the plain IP. No password is stored anywhere on it.
- **`User`** is a login. Each demo session has exactly one OWNER and one ADMIN, unique on `demoSessionId` + `role`,
  because the role switch relies on there being exactly one "other" login. Passwords are bcrypt hashes only. Both logins
  of a session share one password, shown once when the session is created.
- **`LoginAttempt`** records failed sign-ins, role switches and contact form sends for the throttle. It covers a
  15-minute window and is pruned on each write, so it never needs a job. Sign-in and switch rows carry the email;
  contact rows carry the sending demo session instead (`demoSessionId`, optional, cascade-deleted with the demo).

### The studio

The studio's content lives in code: `STUDIO_TEMPLATE` in `lib/studio/template.ts` (class types, instructors, the
weekly slots, the fill plan and the studio regulars). The seed writes no studio rows. Creating a demo session copies
the template into it, inside the creation transaction, so every demo session has its own studio and an admin's edits
reach no one else.

- **`ClassType`**: slug, name, duration, capacity, owner-attends flag (Doga), blurb, who it is for, owner note, image
  path and alt text, display position, `archivedAt` (set instead of deleting when sessions still reference it).
- **`Instructor`**: slug, name, role (job title), bio, image path and alt text, display position.
- **`WeeklySlot`**: class type, instructor, weekday, a Europe/London wall-clock start time (`"HH:MM"`) and `archivedAt`.
- **`ClassSession`**: one dated occurrence of a slot. It snapshots its start and end (UTC), capacity and instructor,
  so later edits to the slot or class type never silently move or shrink a booked session. Unique on slot and start.
  `cancelledAt` is null while the session runs; once the studio cancels it, the row is kept, never deleted (see Cancelled
  sessions).

A special session is a `ClassSession` with no slot: `weeklySlotId` is null, and it carries its own `title`, optional
`note`, `capacity` and end, and `templateSlug` when it is the template's seeded special. A check constraint holds that a
session has a slot or a title, never both and never neither (see Special sessions). Existing sessions needed no backfill.

Slugs (`puppy-flow`, `imogen-aldous`, `tue-senior`) are unique per demo session and the same in the template and
every clone. Creation generates each slot's one occurrence in the 7 days before it (the past week, filled and marked
for attendance) and the next 28 days (`lib/studio/generate-sessions.ts`). A demo lives 24 hours, so they are never
topped up, and existing demos have no past week. Wall-clock times are converted only in `lib/dates/london-time.ts`.
Owner pages and the public timetable show only upcoming sessions.

Reads go through `lib/dal/studio.ts`: a signed-in visitor gets their own demo session's rows, live rows only for class
types; a signed-out visitor gets the template, computed in code with the fill plan's bookings
(`lib/studio/fill-plan.ts`), in the same shape. Deleting a class type, instructor or slot that sessions still use fails
(`NO ACTION`); deleting the demo session removes all of them.

### Admin edits

- Writes go through `app/actions/studio/` (class types, slots, cancelling a session or a single booking) and
  `app/actions/attendance.ts`. Each studio write first
  takes a per-demo advisory lock (`studio:<demoSessionId>`), so caps, the live name and the instructor clash are checked
  under it, then takes `FOR UPDATE` on the sessions it touches, the same locks booking takes.
- Upcoming means starting after now; booked means at least one `BookingDog` or `WaitlistEntry` (waiting or held). Past
  sessions are never changed.
- Slot edits and removals delete the upcoming unbooked sessions and regenerate them in the demo's own 28-day window
  (`upcomingOccurrences`). Booked sessions keep their snapshot and stay on the slot; an occurrence at a kept booked
  session's start is skipped. A slot is archived when sessions remain after a removal, else deleted.
- A cancelled session is kept by slot edits and removals, booked or empty, as a booked one is: it is never deleted or
  regenerated, and an occurrence at its start is skipped. A slot is archived while a cancelled session remains. The
  "booked sessions kept" flashes count running booked sessions only, not cancelled ones.
- Class type text shows on every session at once. Capacity reaches every upcoming session and is refused as a whole when
  it is below any one's booked dogs. Duration changes the end of upcoming unbooked sessions only. A class type is removed
  only with no live slot; it is archived if anything references it, else deleted. A cancelled session is ignored by these
  class type edits: it never blocks a lower capacity and keeps its own capacity and end.
- Archived rows are hidden from the admin lists, public lists and new-slot choices, and don't count toward the caps
  (12 live class types, 40 live slots). An instructor can't have two live slots at the same weekday and start time.

### Special sessions

A special is one dated session of a class type, with its own title and note (for example "Solstice Stretch", run as a
Senior Dog Gentle Stretch). Its length and capacity are its own: class type edits never change them, and a special never
blocks a class type's new capacity or length. A class type can't be removed while it has an upcoming special.

- Admin writes (`app/actions/studio/specials.ts`) take the studio lock, then the session row lock booking takes, and
  check everything in the write, never from the page: the class type and instructor are live in this demo, the start is
  in the future and inside the demo's 28-day window (the one weekly sessions fill), the session ends by 23:59, the
  instructor has no overlapping running session (weekly or special, touching is allowed), and at most 6 running,
  upcoming specials exist (cancelled and started ones don't count).
- Before a dog is booked, held or waiting, every field can change and the special can be removed. After, only the title
  and note change; a changed date, time, class, instructor, length or capacity is refused and nothing is written.
  Cancelling the session is the way out. A started or cancelled special can't be changed or removed. Every refused change or
  removal refreshes the admin's list.
- The template's special, "The Long Lie Down", is created with each demo session on the Sunday 8 to 14 days ahead, so it
  is never in the week. Its `templateSlug` (`long-lie-down`) keeps the signed-out link `/book?special=long-lie-down`
  working whatever its date or title. Its title and note are copied, so an admin's edits don't touch the template.

### Dogs

- **`Dog`**: name, breed, age in whole years (0 is under one year), optional notes, an avatar (0 to 7, one of the
  illustrated set; there is no photo upload) and `removedAt`. It belongs to a demo session and either to the owner login
  (`ownerUserId`) or, for class-booking's studio regulars who have no login, to a named owner (`ownerName`).
- An owner has at most 10 live (not removed) dogs. The cap is checked in the same transaction as the insert, under a
  per-owner lock.
- Removing a dog deletes it, unless past bookings reference it: then `removedAt` is set and every owner read and write
  skips it.
- Every new demo session's owner starts with two dogs from `STUDIO_TEMPLATE.starterDogs`, created in the demo-creation
  transaction.
- Reads and writes go through `lib/dal/dogs.ts` and `app/actions/dogs.ts`, always filtered by the session's
  `demoSessionId` and `ownerUserId`.

### Bookings

- **`Booking`**: a demo session, a class session, the owner login (null for a studio regular's booking) and a created
  time. **`BookingDog`**: one row per dog, carrying the session too, unique on (session, dog), so a dog is in a session
  at most once across all bookings.
- Booking runs in one transaction that locks the session row and the chosen dogs, re-checks each dog is the owner's
  live dog, the session hasn't started, no dog is already in it and every dog fits; otherwise nothing is booked.
- Spots left everywhere is capacity minus `BookingDog` rows minus held `WaitlistEntry` rows (see Waitlist).
- Cancelling a single booking (by the owner or the studio) deletes the booking and its dog rows, then settles the
  session's waitlist. Booking and cancelling close when the session starts. A booking in a cancelled session is kept
  instead, and shows as cancelled (see Cancelled sessions).
- **Attendance**: `BookingDog.attendance` (`PRESENT`, `ABSENT`, or null for unmarked) and `attendanceMarkedAt`, set only
  once the session has started. Clearing a mark sets both back to null. Deleted with the booking, as the dog row is.
- A booking form sends a special's details as the page showed them (`shownDetails`, from `specialDetailsKey`: its start,
  end, class type and instructor). If the admin has moved the special since, the booking is refused with "This session
  has changed." and nothing is booked; a racing edit and booking can't both win.
- Every new demo session gets the template's twelve regulars' dogs (`ownerName`, no login) and their bookings: every
  session of a slot, past week included, is filled until its spots left equals the slot's `targetSpotsLeft`
  (`lib/studio/fill-plan.ts`). The past week is marked present, except `STUDIO_TEMPLATE.pastWeekAbsences`.
  Signed out, the timetable computes the same numbers from the template without a database read.
- Removing a dog deletes its upcoming rows (and any booking left empty), then soft-deletes it if past rows still
  reference it, otherwise deletes it.

### Waitlist

- **`WaitlistEntry`**: one row per waiting dog in a full session: demo session, class session, owner login, dog,
  `joinedAt` and `holdExpiresAt`. Unique on (session, dog). A row with `holdExpiresAt` set is a held spot, and a held
  spot counts as taken everywhere. Only the visitor's owner login waits, never a studio regular.
- Entries are deleted when claimed, declined, left or lapsed, when the dog is removed, and when the session is cancelled.
  No history is kept. Existing demos start with empty waitlists.
- What frees a spot: an admin cancelling a booking, an admin raising a class type's capacity, an owner cancelling a
  booking, and removing a dog that is booked. Each does its own change, then `settleSession` in the same transaction,
  under the session's row lock: lapsed holds end, and the free spots (capacity minus booked dogs minus live holds) are
  held for the first waiting dogs for two hours, or until the session starts if sooner. The emails go out after the
  commit.
- Locks are taken in one order: the studio advisory lock (admin edits only), then session rows by id, then dog rows.
- A job every five minutes (`POST /api/maintenance/expire-holds`, see `deployment.md`) ends lapsed holds and offers each
  spot on. Until it runs, a lapsed hold still counts as taken, so nothing is sold past the line, and any write that
  touches the session ends its lapsed holds first.
- A started session's entries are ignored by settling and go with the demo's purge.

### Cancelled sessions

- The admin cancels one upcoming session (`cancelSession` in `app/actions/studio/sessions.ts`). In one transaction it sets
  `ClassSession.cancelledAt` and deletes the session's waiting and held `WaitlistEntry` rows. Nothing is offered on, and
  no hold-ended email is sent. `BookingDog` and `Booking` rows are untouched: a booking is cancelled because its session
  is, so it stays as a record that the admin still sees and the owner sees as Cancelled.
- It can be cancelled when it is upcoming, empty, full or waitlisted, including one kept from an archived slot. It is
  refused when it has already started, when it is already cancelled (so no second email), and when the demo already holds
  200 cancelled sessions. The limit is there because cancelled rows are never deleted and a slot edit can always make new
  ones; the count runs under the studio lock, so parallel cancels can't pass it.
- The cancel takes the studio lock, then the session's row lock, the same as booking. A booking that landed first is
  cancelled with the session; one that comes after is refused. All checks are made under the locks, never from the page.
- Every other write refuses a cancelled session with its own message and changes nothing: booking, joining the waitlist,
  claiming, declining, the owner's cancel (refused with a flash, no email), the studio's single-booking cancel and
  attendance. Settling and the hold job skip it.
- The owner's login gets at most one email per cancelled session, if any of its dogs were booked, held or waiting there,
  naming the booked dogs and saying that waiting or held dogs are off the waitlist. A regular has no login, so nothing is
  sent for theirs. It is sent after the commit, best effort: a failed send leaves the cancel standing and is logged.
- Removing a dog treats its row in a cancelled session like any other: deleted if upcoming, kept if past.
- Cancelled sessions go with the demo's purge. A cancel is final: there is no way to reinstate one.

### Demo inbox

- **`DemoEmail`**: one message the system would have sent, stored rendered: from and to (name and address), subject,
  plain-text body paragraphs, sign-off, `sentAt` and `readAt` (null while unread). It belongs to a demo session, and
  both of its logins see the same inbox and the same read state.
- Mail is sent through the `Mailer` interface (`lib/email/mailer.ts`); the demo implementation saves the row. Each send
  inserts the message and deletes that demo's messages beyond the newest 100, in one transaction.
- Booking and cancelling send their email after their own write has committed, best effort: a failed send is logged
  and the booking or cancellation stands.
- The contact form (`app/actions/contact.ts`) sends two messages through the same mailer: the studio copy (from the
  name and address the visitor typed, to the studio) and then an automatic reply back to them. The studio copy is the
  send; the reply is best effort. Sends are limited to 5 per demo session and 5 per IP in 15 minutes
  (`CONTACT_SEND` rows in `LoginAttempt`), which also bounds how fast a burst can push older messages past the cap.
- Reads and the mark-read write go through `lib/dal/inbox.ts` and `app/actions/inbox.ts`, filtered by `demoSessionId`.
  Existing demos start with an empty inbox; nothing is backfilled.

Expiry: a demo session is dead at `expiresAt`. Its logins can't sign in and an existing session ends (the JWT carries
the expiry). The rows are deleted by the hourly demo-maintenance purge (`lib/demo/purge-expired-demos.ts`) once the demo
has been expired for over an hour, 50 per run, oldest first; the delete cascades to everything it owns, so a demo's data
is gone within about two hours of expiry.

Rule for later features: every model that holds visitor or studio data has a required `demoSessionId` with
`onDelete: Cascade` and an index, and every DAL read and write filters by `session.user.demoSessionId`.
