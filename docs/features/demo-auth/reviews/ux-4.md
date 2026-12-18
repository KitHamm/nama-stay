Reviewer: ux
Reviewed commit: 348548b704f5a999f9b08cb2774706ff56105865
Scope: re-review since 32d7d52bf050ddd7e7b0057fab92198752d7744b
Blocking: 0
Advisory: 0

# UX review: demo-auth, round 4

## Summary

I re-reviewed the diff since 32d7d52. It touches only `lib/auth/authorize.ts` and `lib/auth/login-throttle.ts`, plus tests, and no page or component changed. Sign-in now records the attempt as a failure inside a short locked transaction, runs bcrypt outside it, and deletes that row again on a correct password. A visitor who types the right password still can't use up their throttle, whether or not their session has expired. A wrong password and an expired session still give the same generic failure. I found nothing new for the user.

## Previous findings

Round 3 had no blocking findings, so there is nothing to check.

## Findings

No findings.

## Journeys walked

- Sign in with the right credentials: completes. The pre-recorded row is deleted, so the throttle count is unchanged.
- Sign in with a wrong password: completes with the same generic failure, and the attempt counts toward the throttle.
- Sign in after the 24-hour session expired: completes with the generic failure, and nothing is left recorded.
- Sign in while throttled: completes. The attempt throws, rolls back, and records nothing.
- Role switch: unchanged by this diff.

## Working well

- The generic failure message is the same for a wrong password, an unknown email and an expired session, so the form reveals nothing about which one it was.
- Moving bcrypt outside the transaction means a slow compare no longer holds a database connection or lock, so other visitors' sign-ins don't queue behind it.
