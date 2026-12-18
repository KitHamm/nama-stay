Reviewer: code
Reviewed commit: 51094a2d666a70490a13af853b6051393e709f87
Scope: full review since 99ae31fc458d71bbd4527acc27853859830390f1
Blocking: 0
Advisory: 3

# Code quality review: demo-auth, round 1

## Summary

Reviewed the full diff: the data model and migration, `authorize`, `authorize-switch`, the throttle, `createDemoSession`, the `auth.ts` and `auth.config.ts` JWT and session handling, the DAL, the Server Actions, the sign-in pages and components, the UI kit and the tests. The code matches `plan.md` and meets every requirement in `description.md`. I found no bugs that block shipping. The main weakness is that the login throttle checks and records in separate steps, so a parallel burst can get past the 5-attempt limit.

## Findings

### [ADVISORY] Login throttle check and record are not atomic

**File:** `lib/auth/authorize.ts:L28-L43`
**Area:** auth (`lib/auth`)
**Criterion:** Bug risk
**Impact:** Small: one file, needs a test

`isSignInThrottled` runs first, then `bcrypt.compare` (about 250 ms at cost 12), then `recordFailedSignIn`. N parallel wrong-password POSTs to `/api/auth/callback/credentials` all see a count below 5 before any of them records a failure. A scripted burst can therefore make far more than 5 guesses. The demo accounts hold throwaway data and the password is 96 bits of randomness, so the practical risk is low. Description line 103 ("five times get Too many attempts") holds for sequential attempts. To close it, record the attempt before the bcrypt compare and delete it on success, or take a per-email advisory lock around the check and the record.

### [ADVISORY] `hashIp` can throw outside the try block in `createDemoAccount`

**File:** `app/actions/auth.ts:L55`
**Area:** auth (`app/actions`)
**Criterion:** Bug risk
**Impact:** Tiny: move one line

If `AUTH_SECRET` is missing, `hashIp` throws before the `try`, so the visitor gets Next's generic error page instead of `SERVER_ERROR_MESSAGE`. Wrap the `hashIp` and `isSignInThrottled` calls in the existing error handling, or let it fail loudly if that is intended.

### [ADVISORY] A correct password for an expired demo counts as a failed sign-in

**File:** `lib/auth/authorize.ts:L36-L40`
**Area:** auth (`lib/auth`)
**Criterion:** Code smell
**Impact:** Tiny: one condition

A visitor returning with the right credentials after expiry gets the generic failure message, as the description requires. It is also recorded as `FAILED_SIGN_IN`, which counts against the IP's throttle and could block them from creating a new demo account for 15 minutes after a few tries. Record the failure only when `!user || !valid`, and return null without recording when the credentials are valid but the session has expired.

## Against the description

- Create-demo button on `/sign-in`, show-once credentials, signed in as owner: met.
- Two emails plus one shared password, bcrypt hash only, no plain password stored: met.
- 24-hour expiry, enforced at sign-in, in the JWT on every request, and in the 5-minute re-check, with the expired message: met.
- Hourly per-IP limit (5) and live cap (200), serialised by an advisory lock, with the specified messages: met.
- Login throttle (5 failures in 15 minutes, per email and per IP) enforced in `authorize`, so a direct POST is covered: met (see the advisory on parallel bursts).
- Role switch derived from the signed cookie and the database, rate limited: met.
- Landing and `next` handling (same-site, role-allowed only): met.
- IP read from `X-Real-IP` or the last `X-Forwarded-For` entry, stored only as an HMAC: met.
- Seeded admin removed, migration deletes old users: met.
- `/account` and `/admin` pages, temporary header: met.
- Studio data cloning into the demo session: later in the plan (studio-schema).

## Working well

- The expiry design is thorough. The token is checked on every request without a database hit, the session callback fails closed, and the DAL and proxy both redirect to `/sign-in?expired=1`.
- `safeNextPath` rejects `//host`, backslashes, control characters and API or sign-in targets, and the tests cover it. Creation is done in one transaction under an advisory lock, with bcrypt hashing kept outside the lock.
