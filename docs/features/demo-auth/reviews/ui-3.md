Reviewer: ui
Reviewed commit: 32d7d52bf050ddd7e7b0057fab92198752d7744b
Scope: re-review since e199f9ab8db4f8f71b4ea1de7edf66b3f4955934
Blocking: 0
Advisory: 0

# UI design review: demo-auth, round 3

## Summary

The diff since the last review touches only `lib/auth/authorize.ts`, `lib/auth/login-throttle.ts` and their unit and integration tests. It changes no pages, components or styles, so nothing in it affects look or behaviour in the UI. The earlier UI review had no blocking findings, and nothing here changes that.

## Previous findings

No blocking findings from earlier rounds.

## Findings

No findings.

## Working well

- The throttle and expired-demo changes stay inside the auth library and leave the sign-in UI alone.
