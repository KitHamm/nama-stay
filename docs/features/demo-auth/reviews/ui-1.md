Reviewer: ui
Reviewed commit: 51094a2d666a70490a13af853b6051393e709f87
Scope: full review since 99ae31fc458d71bbd4527acc27853859830390f1
Blocking: 0
Advisory: 3

# UI design review: demo-auth, round 1

## Summary

I reviewed the sign-in page and its components (`app/sign-in/`), `SiteHeader`, `SwitchRoleButton`, the new UI kit (`components/ui/`), the `@theme` tokens in `app/globals.css`, and the `/account` and `/admin` stubs. Tokens are used by role. The kit is reused throughout, with no hex values or inline styles. The error summary, field errors, pending states and the show-once credentials view are all covered. I found no blocking problems, only small polish items.

## Findings

### [ADVISORY] Header role switch and sign-out buttons may crowd the header at 375px

**File:** `components/SiteHeader.tsx:L17-L28`
**Area:** Next.js app, shared header
**Criterion:** UI consistency
**Impact:** Small: one file

Signed in, the header holds the logo, the "Signed in as ..." text, a "Switch to ..." quiet button and a "Sign out" button. At 375px these wrap onto several rows, and `SwitchRoleButton` right-aligns its error with `items-end`. It holds together but is cramped. Consider stacking the status text above the buttons on small screens with `flex-col sm:flex-row`. The header is marked temporary and `public-pages` replaces it, so this can wait.

### [ADVISORY] Account and admin stubs repeat the same layout

**File:** `app/account/page.tsx:L9-L22`, `app/admin/page.tsx:L9-L22`
**Area:** Next.js app, pages
**Criterion:** DRY
**Impact:** Tiny: no behaviour change

The two pages are near-identical placeholders. That is fine for now, but when real content arrives, put the shared "signed in as" lead in one helper, as `PageHeader` already does for the heading.

### [ADVISORY] Divider text on the sign-in page is one-off markup

**File:** `app/sign-in/_components/SignInPanel.tsx:L28-L32`
**Area:** Next.js app, sign-in
**Criterion:** Reuse
**Impact:** Tiny: extract only if a second use appears

The "or sign in with email and password" divider is built inline. If another page needs it, move it into `components/ui/`. Nothing else in the kit does this today.

## Working well

- `Button` and `ButtonLink` share `buttonClasses`, so links and buttons look identical. Disabled and pending states are dimmed, with `cursor-not-allowed` and `cursor-progress`, and the global `:focus-visible` ring covers focus.
- `ErrorSummary`, `Field` and `AlertBanner` give accessible validation. Focus moves to the summary on error, and the real logo from `public/brand` is used.
