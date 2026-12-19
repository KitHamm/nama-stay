Reviewer: ui
Reviewed commit: 53418bf1349089cc36e681f0cda2c1d581a90e42
Scope: full review since 5a8de0afcf76d23282d5d6abf945d64014a84ab1
Blocking: 1
Advisory: 3

# UI review: public-pages, round 1

## Summary

I reviewed the chrome (SiteHeader, NavLinks, MobileMenu, SiteFooter, StatusScreen), the Home, Classes, Instructors and FAQ pages, and the new kit pieces (Badge, Eyebrow, icons). The build follows the tokens and the existing kit closely, and I found no hex values or inline styles. The one finding that matters is the keyboard focus ring on the dark footer. It uses the global `--color-focus` blue on the `bg-ink` background, so it is nearly invisible. I did not read the design screens or the DemoBanner, 404/error, Demo notice and Accessibility pages in detail.

## Findings

### [BLOCKING] Focus ring is almost invisible on the dark footer

**File:** `components/SiteFooter.tsx:11` (also the `LINK` constant used throughout `FullFooter` and `CompactFooter`)
**Reason:** `docs/project-standards.md` §11 requires visible focus. The `globals.css` comment says `focus` meets 3:1 against `surface`, but not against `ink`.

The global `:focus-visible` outline is 3px `--color-focus` (#2b5d8e). Every footer link sits on `bg-ink` (#222b26), where that blue has a contrast of roughly 2:1. A keyboard user tabbing through the Studio and Account columns, the Demo notice link and the source link gets almost no visible indicator. The same footer is on every page. axe does not measure outline contrast, so the accessibility gate will not catch it. The same applies to the footer logo link.

**Suggested fix:**

```tsx
// before
const LINK = "text-surface hover:text-surface-raised";
// after: an on-dark outline for everything inside the footer
const LINK = "text-surface hover:text-surface-raised focus-visible:outline-surface";
// and add focus-visible:outline-surface to the logo <Link> in FullFooter
// (or set `outline-color` once on both <footer> elements with a `[&_a:focus-visible]:outline-surface` class)
```

### [ADVISORY] Nav bar link current and non-current states differ in shape

**File:** `components/NavLinks.tsx:20`
**Area:** `components/` (site header)
**Criterion:** UI consistency
**Impact:** Tiny: one class string

Only the non-current bar links get `rounded-full`. The current link has a square hover background with a bottom border, while the others have a pill hover with a transparent border. The hover and focus shapes therefore change depending on the page. Give both states the same rounding, or none.

### [ADVISORY] Classes cards repeat the duration and rebuild the Card surface

**File:** `app/classes/page.tsx:30` and `app/classes/page.tsx:54`
**Area:** `app/classes`
**Criterion:** DRY, UI consistency
**Impact:** Small: one file

The article is hand-styled with `rounded-lg border border-border bg-surface-raised p-6 shadow-soft`, which is the kit `Card`'s classes. The `Card` component only renders a `div`, so either add an `as` prop or accept the duplication on purpose. The "Duration" row and the `Badge tone="info"` also say the same thing twice. Drop one of them.

### [ADVISORY] Classes and FAQ copy points to a contact route that does not exist

**File:** `app/classes/page.tsx:22`
**Area:** `app/classes`
**Criterion:** UX
**Impact:** Tiny: one string

The lead says "If unsure, write to us." The design's Contact page and card were deliberately dropped, and the only route is the footer's mailto. Say "write to hello@nama-stay.example" or remove the sentence.

## Working well

- The drawer is a native modal `<dialog>` with focus return, autoFocus on Close, a backdrop click and link-click close, and a reduced-motion-safe animation. It reuses `ICON_BUTTON_CLASSES`, and the bar and drawer share one `NavLinks` component.
- Pages share `PageHeader`, `Eyebrow`, `ButtonLink` and the narrow container consistently. Images have fixed aspect ratios and sizes from `image-sizes.ts`, and the real lockup SVGs are used, including a dark variant for the footer.
