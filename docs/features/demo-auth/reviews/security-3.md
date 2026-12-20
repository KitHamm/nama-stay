Reviewer: security
Reviewed commit: 32d7d52bf050ddd7e7b0057fab92198752d7744b
Scope: re-review since e199f9ab8db4f8f71b4ea1de7edf66b3f4955934
Blocking: 0
Advisory: 1

# Security review: demo-auth, round 3

## Summary

This round carries out Kit's round-2 requests 4 to 6. `lib/auth/authorize.ts` now runs the throttle check, the bcrypt
compare and the failure record in one interactive transaction. `lockSignInAttempts` in `lib/auth/login-throttle.ts`
holds per-email and per-IP `pg_advisory_xact_lock`s for that transaction. The locks are always taken email first, then
IP, so two attempts can't deadlock. The keys are parameterised in `$executeRaw`, and the email has already been
lowercased by Zod, so changing its case doesn't give a separate lock. A throttled attempt throws `TooManyAttempts`,
which rolls the transaction back and reaches the action as before. A correct password for an expired demo now returns
null and records nothing. The integration tests cover parallel bursts for one email and for one IP. I found nothing
blocking. The one advisory is about availability: bcrypt now runs while the transaction holds a pool connection.

## Previous findings

Round 2 had no blocking findings.

## Resolved advisories

- Login throttle check and record are not atomic
- A correct password for an expired demo counts as a failed sign-in

## Findings

### [ADVISORY] Sign-in holds a DB connection and transaction open across bcrypt

**File:** `lib/auth/authorize.ts:L30-58`
**Area:** auth (`lib/auth`)
**Criterion:** Security
**Impact:** Small: one file, a test for the timeout path

`prisma.$transaction(async (tx) => …)` uses Prisma's default interactive-transaction limits (`maxWait` 2 s, `timeout`
5 s) and the `pg` pool default of 10 connections. Each sign-in now holds a pooled connection for the whole bcrypt
compare, about 250 ms at cost 12. Waiters for the same email or IP also hold their connection while they block on the
advisory lock. A flood of sign-ins from many addresses has two effects:

- It can use up the pool, so every other DB query in the app waits.
- Interleaved bcrypt work on the event loop can push a transaction past 5 s. A legitimate sign-in then fails with
  `SERVER_ERROR_MESSAGE` rather than signing in.

This leaks nothing and doesn't weaken the throttle: a timed-out transaction throws and commits nothing, and the caller
never learns whether the password was right. It does widen what a cheap flood can do to availability.

Suggested fix: keep the lock short and leave bcrypt outside it. In a short transaction, lock, check, and insert a
`FAILED_SIGN_IN` row up front. Compare outside the transaction. On success, delete that row by its id. Each parallel
attempt still counts before it compares, so the "5 guesses" guarantee holds. At the least, pass an explicit option so
the limit is a choice:

```ts
// before
return prisma.$transaction(async (tx) => { … });
// after
return prisma.$transaction(async (tx) => { … }, { maxWait: 5_000, timeout: 10_000 });
```

## Working well

- The lock order is fixed (email, then IP) and the transaction is the only path to `recordFailedSignIn` in
  `authorize`. Parallel bursts are serialised for both the per-email limit and the per-IP limit, and the integration
  tests check exactly 5 recorded failures for each.
- An expired demo with the right password now returns the same generic null without writing a record. A visitor whose
  demo has lapsed can't throttle themselves out of creating a new one, and attackers gain nothing, because a wrong
  guess is still recorded.
