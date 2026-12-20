Reviewer: seo
Reviewed commit: e031e2164d1b06a5fcc1e0cd0ecfe18c65b13fce
Scope: full review since c062657b5c97f31c4183824914ef608dc56f013c
Blocking: 0
Advisory: 1

# SEO review: class-timetable, round 1

## Summary

I reviewed the new `/timetable` route (`app/timetable/page.tsx`, `layout.tsx`, `loading.tsx` and the two components) and the links added in the nav, home, classes and 404 pages. The site is deliberately noindex (root `metadata.robots` in `app/layout.tsx`, no sitemap, comment in `app/robots.ts`), so no sitemap entry is expected. The timetable uses `pageMetadata` for its title, description, canonical and Open Graph, and renders its content on the server. I found nothing blocking.

## Findings

### [ADVISORY] Timetable title and description are generic

**File:** `app/timetable/page.tsx:9`
**Area:** public site (`/timetable`)
**Criterion:** SEO
**Impact:** Tiny: one string

The title "Timetable" renders as "Timetable · Nama-Stay". It is unique, but it says little about the page. If the site is ever indexed, "Dog yoga timetable" would carry the search term. The canonical is always `/timetable`, so `?class=` filter URLs correctly collapse to one page, and no change is needed there.

## Pages reviewed

- `/timetable`: "Timetable · Nama-Stay". It has a canonical, a description and OG/Twitter tags through `pageMetadata`. `PageHeader` supplies the h1, with h2 per day and h3 per session. The filter works without JavaScript as a GET form, and the page renders per request.

## Working well

- The filter is a real GET form (`next/form`), so every filtered view is a crawlable, shareable URL, and the canonical points back to `/timetable`.
- The new links use `ButtonLink` with `href`, and the "See sessions" link has screen-reader text naming the class.
