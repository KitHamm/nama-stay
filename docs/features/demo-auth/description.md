# Demo auth

## Purpose
Credentials auth with hashed passwords, sessions and role checks (owner, admin), plus one-click demo sign-in: the
shared studio admin, or a fresh throwaway sandbox owner per visitor. Sandbox creation is capped (200 live) and rate
limited (5 per hour per IP), and login attempts are throttled. There is no registration flow. Everything later
(dog profiles, booking, the admin timetable) builds on the users, roles and DAL helpers this feature settles.

## Users and access
- Public visitor: can open `/sign-in` and use either one-click option.
- Sandbox owner (role OWNER): a throwaway account created by the one-click owner button, isolated from every other
  visitor's data.
- Studio admin (role ADMIN): the one shared, seeded admin account.

## Scope
### In
### Out
- Public registration, password reset, email verification (not planned).
- The scheduled purge of old sandboxes and the admin reseed (`demo-maintenance`).
- Dogs, bookings and inbox data (later features).

## User journeys

## Rules and edge cases
- The email-and-password form signs in to accounts that already exist, and nothing else: the seeded admin (its demo
  email and password are printed on the sign-in page) or the visitor's own sandbox owner. Typing a new email never
  creates an account. Unknown email or wrong password give the same generic message.
- Each sandbox owner gets a generated email (such as `owner-7f3k@nama-stay.demo`) and a random password, hashed with
  bcrypt like any other account. Its account page always shows them, so the visitor can sign back in after signing
  out until the sandbox is purged.
- A new sandbox contains only its owner account. Creating it happens in one place that later features extend with
  starter data (dog-profiles adds the two demo dogs the design mentions).
- "Try as a dog owner" while already signed in as an owner creates nothing and goes to `/account`. Signed out, it
  always creates a fresh sandbox (the old one is reachable only through the email form). Signed in as the admin, it
  signs the admin out and creates a fresh sandbox.
- Signing out of a sandbox leaves it in place until the 24-hour purge.

## Data

## Security and privacy
- Deliberate, documented exception: a sandbox owner's generated password is also stored in plain text, so its
  account page can show it at any time. This is acceptable only because the password is random and generated (never
  chosen by a person, so it is never reused elsewhere), the account holds only throwaway demo data, the plain
  password is shown only to that signed-in owner, and it is deleted with the sandbox. The admin's password and the
  login check itself still use only the bcrypt hash.

## UI and content

## Design
Screens: (to settle)
Differs from the design: (to settle)

## Done when

## Open questions
- Where are throttle and rate-limit counters stored, and how is the visitor's IP read behind nginx?
- What the visitor sees when the sandbox cap or rate limit is hit, or a login is throttled.
- Where each role lands after sign-in, and how `next`/callbackUrl is handled.
- Which pages and chrome (header sign-in/out, `/account`, `/admin` placeholders) this feature builds.
- How a sandbox is marked so the purge job can find it, and what a purged sandbox's session does.
