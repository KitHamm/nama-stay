Reviewer: ux
Reviewed commit: aed74955b3c4db03005d080fa6d91ff8d0305386
Scope: full review since c5c854ac83a6d4581c7177854801c3940196fcb6
Blocking: 0
Advisory: 1

# UX review: Gallery page, round 1

## Summary

I walked every journey in `description.md` through `app/gallery/`, the home strip in `app/page.tsx` and the navigation lists, as a signed-out visitor, a dog owner and an admin. This was a reading of the code, not a run in a browser. All journeys complete; the one finding is a small edge case where a double-click on the outer edge of a grid photo in `Lightbox.tsx` opens the lightbox and closes it again.

## Findings

### [ADVISORY] Visitor opens a photo: a double-click near the grid's outer edge opens the lightbox and closes it at once

**File:** `app/gallery/_components/Lightbox.tsx:L60`
**Area:** public site (`app/gallery`)
**Criterion:** UX
**Impact:** Tiny: one condition in one file
**Decision:** none

The dialog fills the screen and treats any click on itself as a backdrop click. On a wide screen the panel is `max-w-5xl` (1024px), while the grid's photos span about 1112px, so roughly 44px of each outer column lies under the backdrop once the lightbox is open. A visitor who double-clicks there opens the photo with the first click and closes it with the second, so it only flashes. Ignore the later clicks of a multi-click; a single click on the backdrop still closes it.

```tsx
// before
if (event.target === event.currentTarget) event.currentTarget.close();
// after
// detail is the click count: the second click of a double-click that opened the lightbox must not close it.
if (event.target === event.currentTarget && event.detail <= 1) event.currentTarget.close();
```

## Journeys walked

- Visitor finds the page (header, phone drawer, full footer, home strip link): completes. Owners and admins reach it from the footer and the home page, and their header has no Gallery link, as agreed.
- Visitor browses the grid: completes. Two, three or four across, with no captions.
- Visitor opens a photo by click, tap, Enter or Space: completes. Real buttons named from the alt text, a native modal dialog with focus on Close, and the caption and position shown.
- Visitor moves on with Previous, Next or the arrow keys: completes. Wraps at both ends, focus stays on the button used and the move is announced.
- Visitor closes with Close, Escape or the backdrop: completes. Focus returns to the opening photo without scrolling; Back leaves the page.
- Slow or failed connection: completes. The grid version shows and the large file fades in over it only if it loads.
- Without JavaScript: completes. The twelve photos are in the server's HTML.
- Phone at 375px and held sideways at 640px wide or more: completes. Screens under 640px wide held sideways may need to scroll the panel, which the plan's assumptions record.

## Working well

- `PhotoGallery.tsx` puts focus back on the opening button by hand with `preventScroll`, so the visitor stays where they were even where a click doesn't focus a button.
- The large photo in `Lightbox.tsx` is layered over the grid version, so a slow or failed load never leaves a spinner, a broken image or a message.
