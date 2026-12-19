Reviewer: code
Reviewed commit: 53418bf1349089cc36e681f0cda2c1d581a90e42
Scope: full review since 5a8de0afcf76d23282d5d6abf945d64014a84ab1
Blocking: 0
Advisory: 3

# Code review: public-pages, round 1

## Summary

Reviewed the public pages, site chrome (header, drawer, footer), error and 404 pages, `instrumentation.ts` error logging, metadata helpers, noindex config, a11y tooling and the tests. The code is clean and follows the standards: Server Components by default, `"use client"` only for the drawer, nav and footer switch, and signed-out pages never touch the database. I found no bugs and no unmet requirement. The three advisories are minor.

## Findings

### [ADVISORY] Drawer and header repeat the signed-in/out action block

**File:** `components/SiteHeader.tsx:L24-L68`
**Area:** `components/` (site chrome)
**Criterion:** DRY
**Impact:** Small: one file

The desktop actions and the drawer footer both branch on `user` and render the name, `SwitchRoleButton` and sign-out form, differing only in classes and `block`. Extract a small `AccountActions({ user, name, block })` component so a later change (for example a new link) is made once.

### [ADVISORY] Unrelated reformatting in existing files

**File:** `lib/auth/client-ip.ts:L62`, `lib/auth/login-throttle.ts:L43`, `__tests__/unit/lib/auth/authorize.test.ts:L3`
**Area:** `lib/auth`, tests
**Criterion:** Code smell
**Impact:** Tiny: revert or accept

`npm run format` rewrote these auth files and an existing test with no behaviour change. It is harmless and the plan asks for formatting, so it is not blocking. It does add noise to the diff, and the existing test file was touched. Prefer a separate formatting commit next time.

### [ADVISORY] Footer variant depends on the route table in lib/auth/landing

**File:** `components/FooterByPath.tsx:L9`
**Area:** `components/` (site chrome)
**Criterion:** Bug risk
**Impact:** Small: one file

Both full and compact footers are rendered on every request and one is discarded on the client. That is cheap, but the choice depends on `requiredRole(pathname)` matching the route table in `lib/auth/landing`. If a new admin route is added outside that table, it gets the full footer silently. A one-line test over the admin route prefixes would guard it.

## Against the description

- Pages (Home, Classes, Instructors, FAQ, Demo notice, Accessibility, 404, error, global error): met
- Header, drawer and footer for each role, with only built pages linked: met (`lib/site/navigation.ts`)
- Compact footer on admin pages: met
- Drawer opens as a modal `<dialog>`, closes on Escape, returns focus to the menu button, and closes on link click: met
- noindex robots metadata, `X-Robots-Tag` header, and `robots.txt` with no sitemap: met
- Error page shows no details, and errors are logged server-side: met (`instrumentation.ts`)
- Source links render only when `SOURCE_CODE_URL` is set, and `rel="noopener"` is used: met
- Per-page titles, canonical URLs and Open Graph: met (`lib/site/metadata.ts`)
- Classes and Instructors read through the DAL, so they are scoped to the demo session: met (the integration test covers it)
- Playwright and axe checks, desktop and 375px, signed in and out: met
- Static images and alt text: met
- Lighthouse 90+: not verifiable from the diff

## Working well

- `lib/site/navigation.ts` keeps one list per role, so the header, drawer and footer cannot drift apart.
- `MobileMenu` uses native `<dialog>`, which gets focus trapping and Escape handling without custom code. It remounts on a user change, so an open drawer never shows a stale login.
