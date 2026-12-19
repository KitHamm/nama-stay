Reviewer: code
Reviewed commit: 91bb3dac4400de717199e8f5c3bae1ccf1ed4d30
Scope: re-review since 53418bf1349089cc36e681f0cda2c1d581a90e42
Blocking: 0
Advisory: 0

# Code review: public-pages, round 2

## Summary

The only code change since round 1 is `components/SiteFooter.tsx`, which now sets `focus-visible:outline-surface` on the footer links and the logo link so the focus ring shows on the ink background. It uses a design-token class, adds no logic and breaks nothing. I found no new issues.

## Previous findings

Round 1 had no blocking findings.

## Findings

No findings.

## Against the description

- Footer on every page, readable and keyboard-focusable on the dark background: met (focus ring fix).
- All other requirements: unchanged since round 1.

## Working well

- The `LINK` constant keeps the focus style in one place for every footer link, with a comment saying why.
