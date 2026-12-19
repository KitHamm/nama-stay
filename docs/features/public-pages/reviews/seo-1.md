Reviewer: seo
Reviewed commit: 53418bf1349089cc36e681f0cda2c1d581a90e42
Scope: full review since 5a8de0afcf76d23282d5d6abf945d64014a84ab1
Blocking: 0
Advisory: 2

# SEO review: public-pages, round 1

## Summary

I reviewed the root layout, `lib/site/metadata.ts`, `app/robots.ts`, `next.config.ts` and the seven public pages (Home, Classes, Instructors, FAQ, Demo notice, Accessibility, and the 404 and error screens). The site is deliberately noindex, with no sitemap (`description.md` Rules), and that is implemented consistently in the root metadata and the `X-Robots-Tag` header. I found no blocking issues: each page has a unique title and description, a canonical URL, one `h1`, and images with explicit sizes and alt text. The two advisories are about sharing previews and the Home `h1`.

## Findings

### [ADVISORY] Home h1 contains only the logo image

**File:** `app/page.tsx:27`
**Area:** public site (Home)
**Criterion:** SEO
**Impact:** Tiny: one line of text

The Home `h1` wraps the logo `<Image alt="Nama-Stay">`. Its accessible name is just the brand name, and the visible page text has no heading describing the offer. Adding the tagline (for example a visible or `sr-only` "Sit. Stay. Stretch. Yoga classes for dogs") inside the `h1` would give the page a more descriptive main heading. It is advisory because the page is noindex by design.

### [ADVISORY] No Open Graph or Twitter image

**File:** `lib/site/metadata.ts:10`
**Area:** public site (shared metadata helper)
**Criterion:** SEO
**Impact:** Small: one helper plus one image

`pageMetadata` sets Open Graph title, description and URL, but no `images` and no `twitter` card. Links shared on social media or chat will have no preview image. The hero image (`/images/home/hero.webp`) could be the default `openGraph.images` and `twitter: { card: "summary_large_image" }` in the helper. The page-level `openGraph` replaces the layout's, so it needs adding there.

## Pages reviewed

- `/`: "Nama-Stay · Sit. Stay. Stretch." (absolute title)
- `/classes`: "Classes · Nama-Stay"
- `/instructors`: "Instructors · Nama-Stay"
- `/faq`: "FAQ · Nama-Stay"
- `/demo-notice`: "Demo notice and privacy · Nama-Stay"
- `/accessibility`: "Accessibility statement · Nama-Stay"
- `/sign-in`, `/account`, `/admin`: titles "Sign in", "Your account" and "Studio admin". They are noindex through the root metadata and the header, and out of scope as private pages.
- 404 ("Page not found") and error screens: noindex through the same two mechanisms.

## Working well

- noindex is set twice (root `robots` metadata and an `X-Robots-Tag` header on every response), and `robots.ts` allows crawling so crawlers can read it.
- `pageMetadata` gives every page a title through the template, a description, a canonical path resolved on `metadataBase` and matching Open Graph fields. Images use fixed pre-sized dimensions, so there is no layout shift. The FAQ uses native `<details>`, so its content is server-rendered and crawlable.
