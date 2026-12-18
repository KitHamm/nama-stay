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

Expiry: a demo session is dead at `expiresAt`. Its logins can't sign in and an existing session ends (the JWT carries
the expiry). The rows are deleted later by the demo-maintenance purge, which cascades to everything it owns.

Rule for later features: every model that holds visitor or studio data has a required `demoSessionId` with
`onDelete: Cascade` and an index, and every DAL read and write filters by `session.user.demoSessionId`.
