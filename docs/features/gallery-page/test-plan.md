Tests written up to: 47633d6a2fe5827aeccd5a03ff42d10b4db93e33

## Covered
- 12 photos in the description's order with its names, alt text and captions; unique names and files; 600x800 and 1200x1600 webp files; home strip is the original five - `__tests__/unit/lib/content/gallery.test.ts` (unit)
- Page head, one h1, 12 photo buttons, no captions or large files with the page, lightbox closed, metadata - `__tests__/unit/app/gallery/page.test.tsx` (unit)
- Lightbox: opening by click, Enter and Space; caption and position; Next, Previous and arrow keys with wrapping; modified arrows ignored; live region; Close, backdrop and browser-closed (Escape) paths; focus back on the opener; large file only for the photo shown, visible on load, hidden on failure with no message - `__tests__/unit/app/gallery/_components/PhotoGallery.test.tsx` (unit)
- A single click on the backdrop closes; the second and third clicks of a multi-click don't, and a later single click still does - `__tests__/unit/app/gallery/_components/PhotoGallery.test.tsx` (unit)
- A real double-click on a photo where the backdrop appears leaves the lightbox open, and one click there then closes it, desktop and phone projects at 1280x800 - `__tests__/a11y/gallery.spec.ts` (Playwright)
- Home strip eyebrow, heading, link, five photos, nothing opening from it - `__tests__/unit/app/page.test.tsx` (unit)
- Gallery after Instructors in the signed-out header, drawer and footer, not in the owner or admin header - `__tests__/unit/lib/site/navigation.test.ts`, `__tests__/unit/components/SiteHeader.test.tsx`, `__tests__/unit/components/SiteFooter.test.tsx` (unit)
- In a real browser, desktop and phone: axe with the lightbox closed and open; grid columns; button names; no large request until opened; failed large file; native focus, Escape and backdrop; page held still with no sideways shift; Back leaves the page; reduced motion; whole photo, caption and 44px buttons at 375x812 and 667x375 for all 12; no JavaScript; header on one line from 1024px; owner and admin - `__tests__/a11y/gallery.spec.ts`, `__tests__/a11y/public-pages.spec.ts` (Playwright)

## Changed existing tests
- `navigation.test.ts` and `SiteHeader.test.tsx`: the guest and footer lists now include Gallery, and `gallery` is no longer an unbuilt word for signed-out visitors, as the plan lists.
- `public-pages.spec.ts`: `/gallery` added to the pages checked.

## Not covered
- Lighthouse 90+ on `/gallery` - no Lighthouse run in the test setup; check by hand.
- That each new photo shows what its alt text says, and that the large five match the small ones - a visual check (`built.md` records it).
- Screen reader speech itself - the tests check the dialog's name and description and the live region's text.
- A real slow connection - the failed-file path and the hidden-until-loaded state stand in for it.
- Integration tests - the page is static, with no data or authorization of its own.

## Failing on purpose
- none
