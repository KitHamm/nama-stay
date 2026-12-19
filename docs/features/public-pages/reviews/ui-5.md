Reviewer: ui
Reviewed commit: c9b268b36bd6130c29796628e8486e9e0995e0c8
Scope: re-review since b8b75f166b47a2d8f859490accf2e20f8a63bc88
Blocking: 0
Advisory: 0

# UI design review: public-pages, round 5

## Summary

I reviewed the UI changes since round 4: `components/NavLinks.tsx`, `components/ui/Card.tsx`, `app/classes/page.tsx` and `app/page.tsx`. The classes page now uses the shared `Card` with `as="article"` instead of a hand-built surface. The current nav link keeps the pill shape and draws its underline as an inner `after:` bar. I found nothing blocking.

## Previous findings

Round 4 had no blocking findings.

## Findings

No findings.

## Working well

- `app/classes/page.tsx` now uses the shared `Card` (new `as` prop) in place of a one-off article surface, so cards share one definition.
- The current nav link in `components/NavLinks.tsx` keeps the pill shape, and the underline sits inside it without curving at the ends.
