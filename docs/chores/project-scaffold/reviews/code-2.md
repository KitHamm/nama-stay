Reviewer: code
Reviewed commit: 4457fc7d634139cc775c8ea26d65dca532e3ddcc
Scope: re-review since 87cef1b4184c742d1c6d3582e7966145d0f5d618
Blocking: 0
Advisory: 0

# Code review: project-scaffold, round 2

## Summary

I re-reviewed the changes made for Kit's six requests: `auth.ts`, `auth.config.ts`, the new `lib/auth/authorize.ts`, `types/next-auth.d.ts` and the three unit test files. All six requests are done and I found no new problems. A deleted user, or a token with no user id or role, now returns `null` from `jwt`, so Auth.js clears the session. `session` fails closed without throwing, and `lib/dal/index.ts` checks `session?.user`, so a session with no user reads as signed out.

## Previous findings

No blocking findings in round 1.

## Resolved advisories

- Protected-path check matches by loose prefix
- No test for `authorize` in the credentials provider
- Unused `findUnique` mock in the DAL tests

## Findings

No findings.

## Against the description

- Scaffold, auth skeleton, test setup, docs and design committed on `dev`: met.
- Branch cut from local `dev`: met.
- No feature behaviour: met. The new code is hardening of the auth scaffold, and no pages or booking code were added.
- Exceptions (eslint, tsconfig, vitest configs, `package.json` scripts): met. Feedback 3 removed an unused mock from the DAL test, and the plan allows this. No other existing test changed.
- Feedback 1 (segment-anchored path regex): met.
- Feedback 2 (`authorize` extracted and tested): met. Tests cover wrong password, unknown email with the dummy hash, and bad input.
- Feedback 3 (DAL test mock and assertion removed): met.
- Feedback 4 (periodic re-check in `jwt`, `session` fails closed, unit tests): met.
- Feedback 5 (email at most 254 characters, password at most 128): met, with boundary tests.
- Feedback 6 (clean sign-out instead of throwing, tests, typed mock without eslint suppressions): met.

## Working well

- The `jwt` callback checks the token's identity first, with no database call. It then re-checks the account only after `RECHECK_MS`, so a deleted user is signed out without a query on every request.
- The tests use fake timers and typed callback shapes. They cover both sides of the re-check interval, and the missing-`checkedAt` case.
