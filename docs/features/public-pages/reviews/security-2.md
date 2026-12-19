Reviewer: security
Reviewed commit: 91bb3dac4400de717199e8f5c3bae1ccf1ed4d30
Scope: re-review since 53418bf1349089cc36e681f0cda2c1d581a90e42
Blocking: 0
Advisory: 0

# Security review: Public pages, round 2

## Summary

The only code change since round 1 is in `components/SiteFooter.tsx`: a `focus-visible:outline-surface` class added to
the shared footer link style and to the footer logo link. It is styling only. It adds no entry points, data reads,
user input or URLs, so it has no security impact. The round 1 advisory on `instrumentation.ts` still stands, since that
file is unchanged.

## Previous findings

Round 1 had no blocking findings.

## Findings

No findings.

## Working well

- The fix stays inside the footer's styling constants and adds no new data or props, so the chrome's attack surface
  stays as it was in round 1.
