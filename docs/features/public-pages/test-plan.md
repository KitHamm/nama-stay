Tests written up to: a6f6a6b724d17a52b5611122e81e30e7021cf80e

## Covered
- Round 3: current bar link keeps pill, underline via after:, no border-accent - `__tests__/unit/components/NavLinks.test.tsx` (unit)
- Round 3: onRequestError drops the query string - `__tests__/unit/instrumentation.test.ts` (unit)
- Round 3: preview image and summary_large_image card - `__tests__/unit/lib/site/site-url-and-metadata.test.ts` (unit)
- Round 3: Card `as="article"` - `__tests__/unit/components/ui/Card.test.tsx` (unit)
- Round 3: authorize.test.ts reverted to origin/dev (feedback #6, no behaviour change)
- Round 1: drawer closes when the viewport grows past lg, ignores non-wide changes, removes its listener - `__tests__/unit/components/MobileMenu.test.tsx` (unit)
- Round 1: bar links share `rounded-full` in current and other states - `__tests__/unit/components/NavLinks.test.tsx` (unit)
- Round 2: compact footer on /admin and nested admin paths, full footer on look-alike /administrator - `__tests__/unit/components/SiteFooter.test.tsx` (unit)
- Round 2: footer email shows "(not a real address)" and keeps the mailto link - `__tests__/unit/components/SiteFooter.test.tsx` (unit)
- Round 1: AccountActions extraction is behaviour-neutral, covered by existing `SiteHeader.test.tsx`
- Role nav lists, footer account links, `isCurrentPath` - `__tests__/unit/lib/site/navigation.test.ts` (unit)
- `firstSentence`, `capacityLabel`, `ownerLabel` - `__tests__/unit/lib/studio/class-facts.test.ts` (unit)
- Source URL parsing and issues URL - `__tests__/unit/lib/site/source-code.test.ts` (unit)
- Site URL fallback, canonical, Open Graph, absolute Home title - `__tests__/unit/lib/site/site-url-and-metadata.test.ts` (unit)
- `robots.ts`, `X-Robots-Tag` header config - `__tests__/unit/app/robots-and-config.test.ts` (unit)
- Root metadata noindex - `__tests__/unit/app/root-metadata.test.tsx` (unit)
- `onRequestError` logging, no headers - `__tests__/unit/instrumentation.test.ts` (unit)
- SiteHeader signed out, owner, admin, no unbuilt links - `__tests__/unit/components/SiteHeader.test.tsx` (unit)
- NavLinks `aria-current` - `__tests__/unit/components/NavLinks.test.tsx` (unit)
- MobileMenu open, close, link click, focus return - `__tests__/unit/components/MobileMenu.test.tsx` (unit)
- Footer full and compact, source links on and off, no Design system or Contact - `__tests__/unit/components/SiteFooter.test.tsx` (unit)
- Demo notice, accessibility statement, FAQ, 404, error page - `__tests__/unit/app/pages.test.tsx` (unit)
- A class type or instructor edit shows only in its own demo session - `__tests__/integration/lib/dal/public-pages-data.test.ts` (integration)
- axe (WCAG 2.2 AA) on every public page at desktop and 375px, FAQ open, 404, drawer open, noindex header and robots.txt - `__tests__/a11y/public-pages.spec.ts` (a11y)
- axe signed in as owner and admin (header, drawer, `/account`, `/admin`), drawer by keyboard - `__tests__/a11y/signed-in.spec.ts` (a11y)

## Not covered
- Lighthouse 90+ - measured by hand, not a test.
- Tab focus inside the open drawer: a native modal dialog can hand focus to the browser, so the test accepts focus in the dialog or on the body, and rejects focus on the page behind.
- Page-level rendering of Home, Classes and Instructors in jsdom - covered by axe and the data integration test instead.

## Failing on purpose
- none
