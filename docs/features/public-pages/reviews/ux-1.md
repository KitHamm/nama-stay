Reviewer: ux
Reviewed commit: 53418bf1349089cc36e681f0cda2c1d581a90e42
Scope: full review since 5a8de0afcf76d23282d5d6abf945d64014a84ab1
Blocking: 0
Advisory: 3

# UX review: public pages, round 1

## Summary

I walked the visitor, phone, owner, admin, 404 and error journeys through `components/SiteHeader.tsx`, `MobileMenu.tsx`, `NavLinks.tsx`, `SiteFooter.tsx`, the public pages and the status screens. All journeys complete. The drawer is a native modal `<dialog>` that closes on Escape, backdrop and link click and returns focus to the menu button. Error pages show no details. The main gaps are copy that points visitors to a Contact route that does not exist yet, and a drawer that stays open if the window is widened.

## Findings

### [ADVISORY] Classes and FAQ > "write to us" with no way to write
**File:** `app/classes/page.tsx:25`, `lib/content/faq.tsx:33`
**Area:** `app` (public site)
**Criterion:** UX
**Impact:** Tiny: copy only, or link to the footer mailto
The Classes lead ("If unsure, write to us.") and the FAQ nervous-dog answer ("Write to us first and we will suggest a session.") tell visitors to write, but this feature ships no Contact page. The only route is the footer's `mailto:hello@nama-stay.example`, which cannot be delivered. A visitor is told to act and has no working way to. The description says the contact card is left out for later, but it does not mention these two lines. Reword them (for example "If unsure, pick the gentlest one") until contact-form lands.

### [ADVISORY] Phone > drawer stays open when the window grows past lg
**File:** `components/MobileMenu.tsx:42`
**Area:** `app` (public site)
**Criterion:** Accessibility
**Impact:** Small: one effect in one file
The drawer is a modal `<dialog>`. If it is open and the viewport widens past `lg` (rotating a tablet, resizing a window), the page behind stays inert and the drawer stays visible. The menu button is `lg:hidden`, so the user is left with only the Close button on screen. Close the dialog on a `(min-width: 64rem)` matchMedia change.

### [ADVISORY] Footer > "Find us (not really)" mailto
**File:** `components/SiteFooter.tsx:62`
**Area:** `app` (public site)
**Criterion:** UX
**Impact:** Tiny: one line
The email link opens a mail client addressed to a reserved, undeliverable domain. Visitors who write get no reply and no bounce they can understand. Show it as plain text, or add "(not a real address)" beside it, so the fictional framing is clear.

## Journeys walked

- Visitor lands on Home: completes. Banner, hero, intro, four class cards linking to `/classes#slug`, gallery, testimonials and closing "Try the demo" CTA are all present.
- Visitor browses Classes, Instructors and FAQ: completes. The FAQ uses native `<details>`, so it works by keyboard and without JavaScript.
- Visitor on a phone: completes. The drawer uses `showModal`, so focus is trapped and Escape closes it. Focus returns to the menu button, link taps close the drawer, and tap targets are 44px or larger. See the advisory on resizing.
- Visitor reads the Demo notice: completes. It is reachable from the banner, the footer and the FAQ.
- Signed-in owner: completes. Owner nav, name, role switch and Sign out are in both the bar and the drawer.
- Signed-in admin: completes. The admin nav, the link to the public site and the compact footer on `/admin` are present.
- Wrong address: completes. The 404 renders inside the layout with both buttons.
- Server error: completes. Both error pages show a generic message and offer "Try again" and "Go to the home page". `global-error` brings its own document and the demo banner.
- Demo session expired mid-browse: completes. The header and footer fall back to the signed-out view through the DAL.

## Working well

- `MobileMenu` handles the lifecycle well: a native dialog, focus return on close, closing on link navigation, and remounting by user id so a role switch never shows a stale login.
- Status screens and the footer use plain, honest copy, and the source link only renders when configured. Every page has a skip link, `aria-current` on nav, and a visible focus style.
