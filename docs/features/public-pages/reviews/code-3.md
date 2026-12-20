Reviewer: code
Reviewed commit: 434b10cf722b54f327bcfb27141ff77fad9e32f8
Scope: re-review since 91bb3dac4400de717199e8f5c3bae1ccf1ed4d30
Blocking: 0
Advisory: 0

# Code review: public-pages, round 3

## Summary

Since round 2 the diff touches the header and its tests. `components/SiteHeader.tsx` now shares one `AccountActions` component between the desktop row and the drawer. `components/MobileMenu.tsx` closes an open drawer when the viewport reaches `lg`. `components/NavLinks.tsx` moves `rounded-full` into the base bar-link class. I found no new issues.

## Previous findings

Round 2 had no blocking findings.

## Findings

No findings.

## Against the description

- Header with role links, account actions and a drawer on small screens: met (shared actions, drawer closes on wide viewports).
- Current page marked, with consistent link styling: met (rounding now on every bar link).
- All other requirements: unchanged since round 2.

## Working well

- `AccountActions` removes the duplicated signed-in and signed-out markup, and the `block` prop covers the two layouts.
- The `matchMedia` listener in `MobileMenu` is removed on cleanup, and the tests cover the new behaviour.
