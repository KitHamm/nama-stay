Reviewer: ui
Reviewed commit: b8b75f166b47a2d8f859490accf2e20f8a63bc88
Scope: re-review since 434b10cf722b54f327bcfb27141ff77fad9e32f8
Blocking: 0
Advisory: 0

# UI design review: public-pages, round 4

## Summary

The only UI change since round 3 is in `components/SiteFooter.tsx`. The footer contact email is now followed by the plain text "(not a real address)", inside the same paragraph and in the same text style as the address above it. It adds no new tokens, spacing or components, so it doesn't affect the layout or the design.

## Previous findings

Round 3 had no blocking findings.

## Findings

No findings.

## Working well

- The not-real note is plain inline text in the existing footer paragraph, so no new pattern was added to the footer.
