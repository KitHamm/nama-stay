Reviewer: code
Reviewed commit: e57afd32659461eb1fd96ea774f53fa0bc0b6a81
Scope: re-review since 496af8815668edb02dfd5551bab1804db82a570a
Blocking: 0
Advisory: 0

# Code review: gallery-page, round 3

## Summary

I reviewed the new `components/ui/useModalDialog.ts`, its use in `components/ui/Dialog.tsx` and `app/gallery/_components/Lightbox.tsx`, the hover change in `PhotoGallery.tsx`, and the new tests in `Dialog.test.tsx` and `__tests__/a11y/gallery.spec.ts`. Both round 2 requests are done: the dialog behaviour is unchanged, including the lightbox's `event.detail <= 1` guard, and the photo tiles now lift on hover. No existing test was changed and I have no findings.

## Previous findings

The previous code review had no blocking findings.

## Resolved advisories

- Modal dialog wiring is copied from the shared Dialog

## Findings

No findings.

## Against the description

- Public `/gallery` page with a grid of 12 photos (five from the home strip and 7 new), readable by every role: met
- Lightbox with larger photo, caption, position, Previous, Next and Close: met
- Home strip has a visible "Gallery" heading and a "See the full gallery" link: met
- Gallery link after Instructors in the signed-out header, drawer and full footer, and not in the owner or admin header: met
- Out of scope items (uploads, per-photo links, swipe, zoom, filters, opening from the home strip) are not built: met
- Captions show in the lightbox only: met
- Opens by click, tap, Enter or Space: met
- Previous, Next and arrow keys wrap at both ends: met
- Close, Escape and a backdrop click close it, the page stays put and focus returns to the opening photo: met
- Back leaves the page and the address stays `/gallery`: met
- Grid version shows at once, the large file replaces it when loaded, and stays on failure with no spinner or message: met
- Without JavaScript the 12 photos show in the grid: met
- Large files supplied, none loaded until its photo is shown: met
- One typed list holds all 12 in order; the home strip shows the original five from it: met
- Native modal dialog with an accessible name; focus moves in, stays and returns: met
- Each grid photo is a button named from the alt text: met
- A move is announced and focus stays on the button used: met
- Previous, Next and Close are named buttons with a focus ring and 44px targets: met
- Opening animation stops under reduced motion: met
- Whole photo and controls on screen at 375px and on a phone held sideways: met
- Page behind doesn't scroll while the lightbox is open: met
- Static content only, no models, forms, endpoints or third-party scripts: met
- 600x800 and 1200x1600 webp for every photo, the original five keeping their small files: met
- Page head copy, title, description, canonical, Open Graph and noindex: met
- Home strip copy (eyebrow, heading, link): met
- Names, alt text, captions and order match the table: met
- Header doesn't wrap at any width where it shows its links: met
- Accessibility check covers `/gallery` closed and open, desktop and phone: met
- Lighthouse 90+ on `/gallery` except SEO: cannot be checked from the diff; check by hand
- Feedback round 1, request 1 (a double-click near the grid's outer edge no longer opens and closes the lightbox at once): met
- Feedback round 2, request 3 (`Dialog` and the lightbox share the modal wiring in `components/ui/useModalDialog.ts`, with no behaviour change): met
- Feedback round 2, request 4 (photo tiles lift on hover as the class cards do, with the shadow, eased): met

## Working well

- The lightbox keeps its click-count guard at the call site and `Dialog` takes the plain helper, so the shared code carries no flag for either caller.
- `Dialog.test.tsx` covers the nested confirm dialog and every click count, which pins down the "behaves as before" part of request 3.
