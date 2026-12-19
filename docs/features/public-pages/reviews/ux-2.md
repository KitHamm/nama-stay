Reviewer: ux
Reviewed commit: 91bb3dac4400de717199e8f5c3bae1ccf1ed4d30
Scope: re-review since 53418bf1349089cc36e681f0cda2c1d581a90e42
Blocking: 0
Advisory: 0

# UX review: public-pages, round 2

## Summary

The only code change since round 1 is `components/SiteFooter.tsx`: footer links and the logo link now use `focus-visible:outline-surface`, so keyboard focus shows on the dark footer. That improves keyboard use and breaks no journey. Round 1 had no blocking findings.

## Previous findings

Round 1 had no blocking findings.

## Findings

No findings.

## Journeys walked

- Footer navigation by keyboard: completes, and the focus ring is now visible on the ink background.
- All other journeys: unchanged since round 1.

## Working well

- The footer focus fix is made on the shared `LINK` constant, so every footer link gets it.
