Reviewer: code
Reviewed commit: b8b75f166b47a2d8f859490accf2e20f8a63bc88
Scope: re-review since 434b10cf722b54f327bcfb27141ff77fad9e32f8
Blocking: 0
Advisory: 0

# Code review: public-pages, round 4

## Summary

Since round 3 the diff touches `components/SiteFooter.tsx` and its test. The footer email now carries a "(not a real address)" note beside the mailto link, and `SiteFooter.test.tsx` gains tests for the admin route prefixes, a look-alike path (`/administrator`) and the new note. These carry out the two ticked round 2 requests (4 and 5). I found no new issues.

## Previous findings

No blocking findings in round 3.

## Resolved advisories

- Footer variant depends on the route table in lib/auth/landing
- Drawer and header repeat the signed-in/out action block

## Findings

No findings.

## Against the description

- Footer shows the fictional address and email, clearly marked as not real: met.
- Compact footer on admin routes, full footer elsewhere: met, now guarded by tests.
- Feedback request 4 (admin route prefix test): met.
- Feedback request 5 (email marked as not real): met.

## Working well

- The footer tests include `/administrator` as a look-alike, which catches a prefix match that is too loose.
- The email fix is a one-line copy change that keeps the mailto link and its test.
