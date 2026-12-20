# Demo maintenance

## Purpose
Delete demo sessions past their expiry, with everything they own. A demo lives 24 hours and is already dead at
`expiresAt` (no sign-in, the JWT re-check signs it out, the 200 cap counts only live demos), but its rows stay in
Postgres until something deletes them. This feature is that something, so the database stays bounded on one droplet.
No regeneration job: a demo's sessions are generated 4 weeks ahead when it is created.

## Users and access
No visitor-facing UI. Runs as a system job.

## Scope
### In
- A purge route (POST) that deletes expired demo sessions, authenticated by a bearer secret from an env var.
- A system cron entry on the droplet calling it hourly (documented in `deploy/`, with the env var in `.env.example`).
### Out
- A PM2 worker, an in-process timer, or purging as a side effect of demo creation.
- Regenerating or topping up class sessions (a demo lives 24 hours).
- Reseeding a shared admin (no account exists outside a demo session).

## User journeys
- Cron (hourly, on the droplet): `curl` POSTs to the route on localhost with the secret. The route deletes up to 50
  demos expired over an hour ago and answers `200 {"deleted": N, "remaining": true|false}`, logging one line with the
  same counts. On a failure for one demo it logs that demo's id and the error, carries on, and still answers 200 with
  the count it managed. If the database is unreachable it answers 500 and logs the error; the next run tries again.
- Kit by hand: the same `curl` (documented in `deploy/`) to purge now, e.g. after downtime, repeated until
  `remaining` is false.
- A bad or missing secret: 401, nothing deleted, nothing about the reason in the body.
- A visitor whose demo was purged: nothing new; they already see the expired message and can create a new demo.

## Rules and edge cases
- A demo session is purged once its `expiresAt` is more than 1 hour in the past. The grace removes the race with a
  write that began just before expiry. Live demos and demos expired under an hour ago are never touched.
- Purging changes nothing a visitor sees: expiry is already enforced from the JWT alone (`auth.ts` checks
  `demoExpiresAt` before any database lookup), so a visitor of a purged demo still gets "Your demo account has
  expired. Create a new one."
- One run deletes at most 50 demo sessions, oldest `expiresAt` first, one demo per transaction (short locks). The
  response reports how many were deleted and whether more remain; a backlog clears over later runs. Demo creation is
  bounded at 200 live, so 50 an hour always keeps up.
- Overlapping runs (a manual call during the cron's) are harmless: a demo already deleted is simply skipped and not
  counted, and one failed delete is logged and does not stop the rest of the run.
- Correctness never depends on the cron firing: a missed run only leaves dead rows for longer.

## Data
- Deleting a `DemoSession` cascades to its users, studio rows, dogs, bookings, inbox and contact `LoginAttempt` rows.
  Several relations between those rows are `NO ACTION` (session to slot, booking dog to dog, and so on); they are all
  removed in the same cascade, which must be proven by an integration test on a fully populated demo (template clone,
  owner dogs, bookings, attendance, inbox, contact attempts).
- No schema change expected (`DemoSession.expiresAt` is already indexed). Sign-in and switch `LoginAttempt` rows (no
  demo session) keep their own prune-on-write and are not touched.
- Existing data: the first run after deploy purges every demo already expired over an hour, 50 per run.
- New env var: `MAINTENANCE_SECRET`.

## Security and privacy
- The route accepts only POST with `Authorization: Bearer <MAINTENANCE_SECRET>`, compared in constant time. A wrong
  or missing secret gets a plain 401 that reveals nothing. If the env var is missing or too short (under 32
  characters), the route refuses every call: it is never open by default.
- The nginx vhost denies the path to anything not from 127.0.0.1; cron calls the app on localhost. The secret is the
  second layer.
- The secret lives only in env (`.env.example` gets a placeholder; the real value only on the server and in the cron
  entry's environment, never in the repo).
- Purging is the retention policy: a demo's hashed IP, logins, dogs, bookings and inbox are gone within about two hours
  of expiry.

## UI and content
None.

## Design
None (no visible UI).

## Done when
- An integration test: a live demo, one expired 30 minutes ago and one expired 2 hours ago (fully populated); a run
  deletes only the last, with every row it owned, and leaves the others intact.
- More than 50 eligible demos: one run deletes 50 oldest-first and reports `remaining: true`; the next finishes.
- Wrong, missing or short-env secret gets 401 and deletes nothing; GET is refused.
- `deploy/` documents the cron line, the nginx localhost-only block and the manual `curl`; `.env.example` has the
  placeholder.
- Logs show one counts line per run and no visitor data.

## Open questions

