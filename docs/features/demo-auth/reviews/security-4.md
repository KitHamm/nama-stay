Reviewer: security
Reviewed commit: 348548b704f5a999f9b08cb2774706ff56105865
Scope: re-review since 32d7d52bf050ddd7e7b0057fab92198752d7744b
Blocking: 0
Advisory: 0

# Security review: demo-auth, round 4

## Summary

This round carries out Kit's round-3 requests 7 and 8. In `lib/auth/authorize.ts` the transaction is now short: it
takes the per-email and per-IP advisory locks, runs the throttle check and inserts a `FAILED_SIGN_IN` row up front.
The user lookup and `bcrypt.compare` run after the transaction commits, so they hold no lock or pooled connection. A
right password deletes only the attempt's own row, by the id that `record` in `lib/auth/login-throttle.ts` now
returns. An expired demo is still refused after that row is deleted. Every parallel attempt is counted before it
compares, so the 5-guess limit still holds per email and per IP. I found nothing blocking.

## Previous findings

Round 3 had no blocking findings.

## Resolved advisories

- Sign-in holds a DB connection and transaction open across bcrypt

## Findings

No findings.

## Working well

- The design fails closed. If the lookup or the compare throws after the transaction, the up-front row stays and
  counts as a failure. Nothing an attacker sends can remove a row: the `deleteMany` runs only after a valid password,
  and it deletes by the attempt's own id, never by email or IP. The new integration test checks that earlier failures
  survive repeated right-password sign-ins.
- An unknown email still costs one bcrypt compare against `DUMMY_HASH` and returns the same `null`. The extra delete
  runs only on a valid password, so timing still doesn't reveal which accounts exist.
