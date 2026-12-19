Reviewer: ui
Reviewed commit: 434b10cf722b54f327bcfb27141ff77fad9e32f8
Scope: re-review since 91bb3dac4400de717199e8f5c3bae1ccf1ed4d30
Blocking: 0
Advisory: 1

# UI design review: public-pages, round 3

## Summary

I reviewed the changes to `components/NavLinks.tsx`, `components/MobileMenu.tsx` and `components/SiteHeader.tsx`. The header's account actions are now one shared `AccountActions` component. The drawer closes when the window grows past lg. The bar links now share one rounding. The markup and classes the visitor sees are the same as before, and I found nothing blocking. One advisory covers how the current link's underline looks on a fully rounded link.

## Previous findings

Round 2 had no blocking findings.

## Findings

### [ADVISORY] Current bar link underline on a rounded-full link

**File:** `components/NavLinks.tsx:10`
**Area:** `components` (public site header)
**Criterion:** UI consistency
**Impact:** Tiny: one class

`BAR_LINK` now sets `rounded-full` on every link, so the current link's `border-b-2 border-accent` follows the pill curve. A bottom border on a `rounded-full` box tapers into a crescent that is thicker in the middle and thin at the ends. This is not a straight underline. This may be what was wanted, since it matches the hover pill. If a flat underline is wanted, use an inset underline such as `after:` or `shadow-[inset_0_-2px_0]`, or keep the current link square. Check it in the browser once.

## Working well

- `AccountActions` removes the duplicated signed-in and signed-out markup. The desktop row and the drawer footer still look different through the `block` prop, and both use the shared `Button`, `ButtonLink` and `SwitchRoleButton`.
- The drawer closes at the same `64rem` breakpoint as `lg`. The listener is removed on cleanup. The unit tests cover this and the link rounding.
