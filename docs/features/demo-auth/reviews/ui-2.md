Reviewer: ui
Reviewed commit: e199f9ab8db4f8f71b4ea1de7edf66b3f4955934
Scope: re-review since 51094a2d666a70490a13af853b6051393e709f87
Blocking: 0
Advisory: 0

# UI design review: demo-auth, round 2

## Summary

The diff since the last review touches only `app/actions/auth.ts`, `lib/auth/client-ip.ts`, `lib/demo/create-demo-session.ts`, their tests and the README. No page, component or stylesheet changed, so there is nothing new to check for design, tokens, states or responsive behaviour. The earlier review had no blocking findings, and its three advisories still stand.

## Findings

No findings.

## Working well

- The server-side changes leave the existing sign-in UI contract (the error message for a throttled IP) unchanged, so the screens behave as before.
