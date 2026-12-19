Reviewer: ui
Reviewed commit: 91bb3dac4400de717199e8f5c3bae1ccf1ed4d30
Scope: re-review since 53418bf1349089cc36e681f0cda2c1d581a90e42
Blocking: 0
Advisory: 0

# UI design review: public-pages, round 2

## Summary

The only code change since the last review is `components/SiteFooter.tsx`, which sets `focus-visible:outline-surface` on the shared footer `LINK` constant and on the logo link. That fixes the one blocking finding from round 1. The earlier advisories still stand and nothing new was raised.

## Previous findings

- **Focus ring is almost invisible on the dark footer:** **Fixed.** Every footer link in the full and compact footers uses `LINK`, and the logo link has the same class. The global `:focus-visible` rule in `app/globals.css` sets the outline width and offset, so the colour override keeps the 3px outline and uses the light surface token on ink.

## Findings

No findings.

## Working well

- The fix reuses the existing `LINK` constant and a theme token, with no hex values and no per-link duplication.
- The comment above `LINK` explains why the override exists.
