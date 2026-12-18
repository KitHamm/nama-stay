Reviewer: ux
Reviewed commit: 32d7d52bf050ddd7e7b0057fab92198752d7744b
Scope: re-review since e199f9ab8db4f8f71b4ea1de7edf66b3f4955934
Blocking: 0
Advisory: 0

# UX review: demo-auth, round 3

## Summary

I re-reviewed `lib/auth/authorize.ts` and `lib/auth/login-throttle.ts`. The diff is server-side only: the throttle check, password compare and failure record now run in one transaction under a per-email and per-IP lock. No page, component or message changed. A throttled attempt still throws `TooManyAttempts`, so the visitor sees the same "too many attempts" message. An expired demo with the right password gets the same generic failure as before, and no longer uses up the visitor's throttle.

## Previous findings

No blocking findings in round 2.

## Findings

No findings.

## Journeys walked

- Create a demo account: unchanged by this diff, still completes.
- Sign in: completes. A wrong password gives the generic failure. After five failures the throttle message appears. An expired demo with the right password gets the generic failure and costs no throttle attempt, which is kinder to the visitor.
- Role switch, sign out, expiry and the protected-page redirect: unchanged, and they still complete.

## Working well

- A throttled attempt rolls back and records nothing, so a visitor who keeps retrying doesn't extend their own lockout.
- Expired-demo sign-ins are no longer counted as failed guesses, so a visitor returning after 24 hours isn't locked out by the throttle.
