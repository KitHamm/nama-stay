Reviewer: ux
Reviewed commit: a1cf64033b58d30d93ca89d5a6ccb5689115d8bf
Scope: re-review since 348548b704f5a999f9b08cb2774706ff56105865
Blocking: 0
Advisory: 0

# UX review: demo-auth, round 5

## Summary

The only non-doc change since the last review is in `lib/auth/authorize.ts`. A failing cleanup delete no longer fails a correct sign-in, and the failure is logged. No pages, components or copy changed, so the earlier journeys are unaffected. This also helps the user, because a database blip no longer turns a right password into a "wrong password" message.

## Previous findings

No blocking findings in the previous review (ux-4).

## Findings

No findings.

## Journeys walked

- Sign in with correct credentials: completes, and the cleanup failure no longer blocks it.
- Sign in with wrong credentials: unchanged, still the generic failure and the throttle.
- Expired demo session: unchanged, still the generic failure with no record.

## Working well

- The cleanup error is caught and logged, and the sign-in carries on with a correct password.
