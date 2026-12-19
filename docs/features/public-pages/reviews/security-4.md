Reviewer: security
Reviewed commit: b8b75f166b47a2d8f859490accf2e20f8a63bc88
Scope: re-review since 434b10cf722b54f327bcfb27141ff77fad9e32f8
Blocking: 0
Advisory: 0

# Security review: public pages, round 4

## Summary

The diff since round 3 covers Kit's round 2 requests 4 and 5. `components/SiteFooter.tsx` adds a static
"(not a real address)" note beside the footer mailto link. `__tests__/unit/components/SiteFooter.test.tsx` adds tests
for the compact footer on admin paths, the full footer on look-alike paths (`/administrator`) and the email note. The
change adds no entry point, data read, user input or secret. The footer variant is only presentational: admin access is
still enforced server-side and does not depend on it. Nothing to raise.

## Previous findings

Round 3 had no blocking findings.

## Findings

No findings.

## Working well

- The new look-alike path test (`/administrator`) confirms the admin prefix match is segment-bounded and not a loose
  `startsWith`, so the compact footer can't be triggered by a path that only resembles an admin route.
