Reviewer: ux
Reviewed commit: c9b268b36bd6130c29796628e8486e9e0995e0c8
Scope: re-review since b8b75f166b47a2d8f859490accf2e20f8a63bc88
Blocking: 0
Advisory: 0

# UX review: public-pages, round 5

## Summary

Reviewed the round 3 changes: the flat current-page underline in `components/NavLinks.tsx`, `Card as="article"` on `app/classes/page.tsx`, the screen-reader-only heading text on the home page, and the preview image metadata. Nothing here breaks a journey. The duration badge removed from the classes page is already shown in the Duration row of the same list, so no information is lost.

## Previous findings

No blocking findings in ux-4.

## Findings

No findings.

## Journeys walked

- Visitor browses home, classes and other public pages through the header bar and drawer: completes. The current link keeps its pill shape and is still marked with `aria-current`. The underline is drawn inside the pill and is not the only cue, because the link is also bold.
- Visitor reads the classes list: completes. Each class is a labelled article with duration, capacity and owner details.
- Visitor shares a link: completes. Pages now carry a preview image and a large image card.

## Working well

- The current nav link is marked three ways: `aria-current`, bold text and an underline bar. It keeps a 44px tap height.
- The home `h1` gets an accessible text name through the sr-only span, so it doesn't rely only on the logo's alt text.
