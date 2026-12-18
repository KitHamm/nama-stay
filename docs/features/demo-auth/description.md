# Demo auth

## Purpose
A normal credentials login (email and password), with no public registration. Where a "register" link would be, the
sign-in page explains that visitors can create a demo account that lasts 24 hours, with a button to create one.
Creating it makes a private, sectioned-off slice of the database (a **demo session**) holding its own owner login and
its own admin login, both given to the visitor. Everything the visitor does with those logins (dogs, bookings,
timetable edits, inbox) belongs to that demo session and can only be seen through its logins. No visitor ever sees
another visitor's data.

## Users and access
- Public visitor: sees the sign-in form and the "create a 24-hour demo account" button.
- Demo owner (role OWNER) and demo admin (role ADMIN): the two logins of one demo session. Each can reach only its
  own demo session's data.

## Scope
### In
- Credentials sign-in (bcrypt, JWT sessions, role checks at the DAL, login throttling).
- The `DemoSession` model that owns a demo's logins and, later, all its data.
- Creating a demo session (owner login plus admin login, generated credentials) behind a cap and a rate limit.
- Showing the visitor their credentials once, after creation.
- Pages: `/sign-in` (form, create-demo button, limit, throttle and expired messages), the show-once credentials page,
  and bare `/account` and `/admin` landing pages that show who is signed in. A small temporary header carries
  sign-in, sign-out and the role switch; public-pages later replaces it with the designed topbar and drawer.
### Out
- Public registration, password reset, email verification (not planned).
- The scheduled purge of expired demo sessions (`demo-maintenance`); this feature only records the expiry.
- Dogs, bookings, timetable and inbox data (later features, which must scope to the demo session).

## User journeys
- Switching: while signed in, the header shows "Switch to studio admin" (or "Switch to dog owner"). It signs the
  visitor in as the other login of the same demo session with no password re-entry. A Server Action derives the
  target from the current session's demo session (never from client input), so it can only reach the visitor's own
  other login, and it is rate limited like sign-in.
- Landing: after sign-in an owner lands on `/account` and an admin on `/admin`. If sign-in was triggered by a
  protected page, they return to it only when it is a same-site path their role may open; otherwise they get their
  role home. External URLs and `//host` tricks are ignored. After creating a demo account the visitor lands on the
  show-once credentials page (signed in as the owner), then continues to `/account`.

## Rules and edge cases
- A demo session expires 24 hours after creation.
- Both logins of a demo session are generated together: two emails (an owner one and an admin one, unique per demo
  session) and ONE random password shared by both, so there is less to forget.
- The credentials are shown once, right after creation, with a note to save them; the visitor is signed in as the
  owner at that moment. Only bcrypt hashes are stored, never the plain password. A lost password means creating a
  new demo account.
- Unknown email or wrong password give the same generic message.
- A demo session is dead at `expiresAt`, even before the purge job deletes its rows: sign-in with its logins fails
  (the generic message), and the JWT re-check in `auth.ts` (which already looks the user up every few minutes) also
  checks the demo session's expiry and signs the visitor out. They land on `/sign-in` with "Your demo account has
  expired. Create a new one." The purge job only deletes the rows.
- If the hourly limit is hit, the sign-in page says: "You've created several demo accounts recently. Try again in
  about N minutes, or sign in with one you already have." If the 200 cap is hit: "The studio is fully booked with
  demo visitors right now. Try again soon." Nothing is created, and the page stays usable.
- No account exists outside a demo session: the seeded shared admin (`admin@nama-stay.demo` in `prisma/seed.ts`) is
  removed. The seed no longer creates users, and the "reseed the admin account" job in demo-maintenance and the
  feature list is no longer needed.
- Studio data is copied per demo session: creating a demo session clones a template timetable (class types, weekly
  schedule, dated sessions) into it, so the visitor's admin edits and the remaining spots reflect only that demo
  session. demo-auth sets the rule (every studio row carries a `demoSessionId`) and provides the one create-a-demo
  step that studio-schema extends with the cloning. The cap (200 live) and the 24-hour purge keep the row count bounded.

## Data
- Counters live in Postgres, with no extra infrastructure. The creation limit (5 per hour per IP) counts
  `DemoSession` rows by hashed IP in the last hour. The login throttle uses a small `LoginAttempt` table keyed by
  email and hashed IP, checked and recorded inside the Credentials `authorize` callback (standards §6).
- `DemoSession`: id, createdAt, expiresAt, and the creating IP (hashed). No plain-text password is stored anywhere.
- `User` gains a link to its `DemoSession`; every later feature's rows carry the demo session too.

## Security and privacy
- Login throttle: after 5 failed attempts in 15 minutes for the same email, or from the same IP, further attempts
  are refused with "Too many attempts, try again in a few minutes". Enforced in `authorize`, not only in the action.
- The visitor's IP is read from the value nginx appends (`X-Real-IP`, or the last `X-Forwarded-For` entry), never the
  first, client-supplied entry. IPs are stored only as a salted hash.

## UI and content
- `/sign-in`: the page head, a notice (in place of "register") that visitors can create a demo account that lasts 24
  hours with a "Create a 24-hour demo account" button, a divider, and the email and password form. The designed
  "Try as..." one-click cards are replaced by the single create button.
- Form errors follow the design's pattern (error summary plus field errors, focus moved to the summary). Sign-in
  failures use one generic message. Tone stays clear and plain in forms and errors.

## Design
Screens: docs/design/nama-stay/01-nama-stay-sit-stay-stretch.html (the Sign in screen, with its validation-errors
state and its "sign in to see that page" state). The show-once credentials page, `/account` and `/admin` have no
design and follow the existing screens and tokens.
Differs from the design:
- The two one-click "Try as..." cards are replaced by one notice and a "Create a 24-hour demo account" button.
- The design's hint ("any email, any password of 8 or more characters, an email containing admin signs in as the
  admin") is removed: it is faked, and the real form only signs in to existing accounts.
- The real form does not enforce a minimum password length on sign-in (only that one is entered); the design's
  8-character check was a fake.
- States the design does not show are added: too many attempts, creation limit hit, studio full, demo expired, and
  wrong email or password (one generic message).
- The design's `?need=admin|owner` notice becomes "Sign in as a studio admin / dog owner to see that page".

## Done when
- On `/sign-in` I press "Create a 24-hour demo account", see an email each for the owner and the admin plus one
  shared password, once, and I am signed in as the owner on `/account`.
- I can switch to the studio admin and back, and sign out and back in with the saved email and password.
- A second browser creating its own demo account cannot see or reach anything of mine, in either role, and an owner
  cannot open `/admin`.
- Wrong passwords five times get "Too many attempts", including when posted straight to the Auth.js endpoint.
- The sixth demo account created from one IP in an hour is refused with the message; the 201st live demo is refused.
- After `expiresAt` my logins stop working and I am sent to `/sign-in` with the expired message.
- No plain-text password is stored, and no seeded admin exists.

## Open questions
