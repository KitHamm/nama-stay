Reviewer: seo
Reviewed commit: c9b268b36bd6130c29796628e8486e9e0995e0c8
Scope: re-review since b8b75f166b47a2d8f859490accf2e20f8a63bc88
Blocking: 0
Advisory: 0

# SEO review: public-pages, round 5

## Summary

The diff adds a shared preview image and `summary_large_image` Twitter card in `lib/site/metadata.ts`, a screen-reader h1 text on the home page, a `Card as="article"` on `/classes`, and a nav underline restyle. All of it helps or is neutral for SEO, and nothing blocks.

## Previous findings

Round 4 had no blocking findings.

## Findings

No findings.

## Pages reviewed

- `/`: "Nama-Stay · Sit. Stay. Stretch." (h1 now carries the text "Sit. Stay. Stretch. Yoga classes for dogs" alongside the logo alt)
- `/classes`: "Classes · Nama-Stay" (each class is now an `article` through `Card`; the h2 per class is unchanged)
- `/instructors`: "Instructors · Nama-Stay" (unchanged, gains the preview image)
- `/faq`: "FAQ · Nama-Stay" (unchanged, gains the preview image)
- `/demo-notice`: "Demo notice and privacy · Nama-Stay" (unchanged, gains the preview image)
- `/accessibility`: "Accessibility statement · Nama-Stay" (unchanged, gains the preview image)

## Working well

- `pageMetadata` now gives every public page an Open Graph image (`/images/home/hero.webp`, which exists) and the large Twitter card, resolved on `metadataBase`.
- The home h1 now has real text for crawlers and assistive tech instead of only an image alt.
