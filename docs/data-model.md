# Data model

Every visitor gets a private slice of the database: a **demo session**. Everything a visitor makes belongs to their
demo session and can only be seen through its logins.

- **`DemoSession`** owns everything a visitor makes. It holds `expiresAt` (24 hours after creation) and a keyed hash of
  the creating IP, never the plain IP. No password is stored anywhere on it.
- **`User`** is a login. Each demo session has exactly one OWNER and one ADMIN, unique on `demoSessionId` + `role`,
  because the role switch relies on there being exactly one "other" login. Passwords are bcrypt hashes only. Both logins
  of a session share one password, shown once when the session is created.
- **`LoginAttempt`** records failed sign-ins and role switches for the throttle. It covers a 15-minute window and is
  pruned on each write, so it never needs a job.

### The studio

The studio's content lives in code: `STUDIO_TEMPLATE` in `lib/studio/template.ts` (class types, instructors, the
weekly slots, the fill plan and the studio regulars). The seed writes no studio rows. Creating a demo session copies
the template into it, inside the creation transaction, so every demo session has its own studio and an admin's edits
reach no one else.

- **`ClassType`**: slug, name, duration, capacity, owner-attends flag (Doga), blurb, who it is for, owner note, image
  path and alt text, display position.
- **`Instructor`**: slug, name, role (job title), bio, image path and alt text, display position.
- **`WeeklySlot`**: class type, instructor, weekday and a Europe/London wall-clock start time (`"HH:MM"`).
- **`ClassSession`**: one dated occurrence of a slot. It snapshots its start and end (UTC), capacity and instructor,
  so later edits to the slot or class type never silently move or shrink a booked session. Unique on slot and start.

Slugs (`puppy-flow`, `imogen-aldous`, `tue-senior`) are unique per demo session and the same in the template and
every clone. Sessions are generated once, at creation, for the next 28 days: each slot's next four occurrences
(`lib/studio/generate-sessions.ts`). A demo lives 24 hours, so they are never topped up. Wall-clock times are
converted only in `lib/dates/london-time.ts`.

Reads go through `lib/dal/studio.ts`: a signed-in visitor gets their own demo session's rows; a signed-out visitor
gets the template, computed in code at full capacity, in the same shape. Studio writes arrive with admin-timetable.
Deleting a class type, instructor or slot that sessions still use fails (`NO ACTION`); deleting the demo session
removes all of them.

Expiry: a demo session is dead at `expiresAt`. Its logins can't sign in and an existing session ends (the JWT carries
the expiry). The rows are deleted later by the demo-maintenance purge, which cascades to everything it owns.

Rule for later features: every model that holds visitor or studio data has a required `demoSessionId` with
`onDelete: Cascade` and an index, and every DAL read and write filters by `session.user.demoSessionId`.
