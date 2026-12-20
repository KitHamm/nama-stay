Reviewer: code
Reviewed commit: a1cf64033b58d30d93ca89d5a6ccb5689115d8bf
Scope: re-review since 348548b704f5a999f9b08cb2774706ff56105865
Blocking: 0
Advisory: 0

# Code review: demo-auth, round 5

## Summary

Reviewed the round 4 change in `lib/auth/authorize.ts` and `__tests__/unit/lib/auth/authorize.test.ts`. The cleanup delete after a correct password is now wrapped in try/catch and logged with the project's `log.error(msg, {}, toError(error))` shape, so a database blip no longer fails a correct sign-in. The new test covers it. Nothing new to raise.

## Previous findings

Round 4 had no blocking findings.

## Resolved advisories

- Cleanup delete after a right password is unguarded

## Findings

No findings.

## Against the description

- Login throttle (5 failures per email or IP in 15 minutes), atomic: met, unchanged.
- Expired demo session cannot sign in, generic failure, no throttle use: met. The delete (or its swallowed failure) still happens before the expiry check.
- Feedback #9 (guard the cleanup delete, test that a failing delete still signs in): met.
- All earlier requirements: unchanged and still met.

## Working well

- The failure is logged with the same logger and `toError` pattern as `app/actions/auth.ts`, so it stays visible without breaking the sign-in.
- The test asserts both the successful result and that the error was logged once.
