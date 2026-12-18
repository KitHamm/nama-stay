Reviewer: ui
Reviewed commit: 348548b704f5a999f9b08cb2774706ff56105865
Scope: re-review since 32d7d52bf050ddd7e7b0057fab92198752d7744b
Blocking: 0
Advisory: 0

# UI design review: demo-auth, round 4

## Summary

The diff since round 3 changes only `lib/auth/authorize.ts`, `lib/auth/login-throttle.ts` and their unit and integration tests (the sign-in transaction and bcrypt handling). No page, component or stylesheet changed, so the design, tokens, spacing, states and responsive behaviour I approved in round 3 are unchanged.

## Previous findings

Round 3 had no blocking findings. Round 1 had none either.

## Findings

No findings.

## Working well

- The change stays in the auth library, so the sign-in and header UI is untouched.
