Reviewer: ux
Reviewed commit: e199f9ab8db4f8f71b4ea1de7edf66b3f4955934
Scope: re-review since 51094a2d666a70490a13af853b6051393e709f87
Blocking: 0
Advisory: 0

# UX review: demo-auth, round 2

## Summary

I re-reviewed the changes to `app/actions/auth.ts`, `lib/demo/create-demo-session.ts` and `lib/auth/client-ip.ts`. Round 1 had no blocking findings. The new diff is server-side only. It moves the limit check ahead of the bcrypt work and puts the throttle check inside the try block, so a failure there now returns a server error instead of an unhandled exception. The visitor-facing messages and states are the same, and nothing new breaks a journey.

## Previous findings

No blocking findings in round 1.

## Findings

No findings.

## Journeys walked

- Create a demo account: completes. A refused visitor (throttled, over the hourly limit or live cap full) gets the same messages, and gets them faster. A failure in the throttle lookup now shows the server error banner instead of a crash.
- Sign in, role switch, sign out, expiry and the protected-page redirect: unchanged by this diff, and they still complete.

## Working well

- The limit check runs twice, once before the bcrypt work and once under the lock. A refused visitor gets a quick answer, and two simultaneous requests still can't pass the limit.
- The `retryInMinutes` value is clamped to at least 1, so the visitor never sees "try again in 0 minutes".
