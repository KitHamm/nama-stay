Reviewer: security
Reviewed commit: a1cf64033b58d30d93ca89d5a6ccb5689115d8bf
Scope: re-review since 348548b704f5a999f9b08cb2774706ff56105865
Blocking: 0
Advisory: 0

# Security review: demo-auth, round 5

## Summary

This round carries out Kit's request 9. In `lib/auth/authorize.ts` the `deleteMany` that removes the up-front
failed-attempt row after a correct password now sits in a try/catch. If it fails, the error is logged and sign-in
carries on, and a new unit test in `__tests__/unit/lib/auth/authorize.test.ts` covers this. The catch is reached only
after a valid password. It doesn't skip the throttle, which ran earlier inside the transaction, or the expiry check,
which still runs afterwards. So a visitor can't use it to get round either one. I found nothing blocking.

## Previous findings

Round 4 had no blocking findings.

## Findings

No findings.

## Working well

- The change fails safe. When the delete fails, the stray row stays and counts as one extra failure against that
  email and IP. That makes the throttle slightly stricter, never looser. An expired demo session is still refused
  after the catch.
- The log line names no email, IP hash or password. The metadata object is empty and only the error is attached, so
  no personal data goes into the logs.
