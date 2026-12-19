Reviewer: security
Reviewed commit: 11720e5b642afda00746a2c31be1d79d4a020e53
Scope: re-review since e51410cfe33403447395a1d9eea1491df569672c
Blocking: 0
Advisory: 0

# Security review: Dog profiles, round 3

## Summary

This round only answers Kit's round 2 request (feedback 10). It reverts two formatting-only hunks, in
`__tests__/unit/lib/auth/authorize.test.ts` (the `vi.hoisted` block) and `__tests__/unit/components/SiteFooter.test.tsx`
(one assertion), back to their earlier layout. The mocks, assertions and tested behaviour are the same as before. No
application code, Server Action, DAL read, route or auth path changed, so the ownership and `demoSessionId` scoping
checked in round 1 still holds. I found nothing blocking.

## Previous findings

Round 2 had no blocking findings.

## Findings

No findings.

## Working well

- The revert leaves the login-throttling mocks in `authorize.test.ts` (`isSignInThrottled`, `recordFailedSignIn`,
  `lockSignInAttempts`) exactly as they were, so the coverage of the sign-in throttle hasn't changed.
