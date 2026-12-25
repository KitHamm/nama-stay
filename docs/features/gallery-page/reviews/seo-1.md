Reviewer: seo
Reviewed commit: aed74955b3c4db03005d080fa6d91ff8d0305386
Scope: full review since c5c854ac83a6d4581c7177854801c3940196fcb6
Blocking: 0
Advisory: 2

# SEO review: gallery page, round 1

## Summary

Reviewed the new `/gallery` page (`app/gallery/page.tsx`, `app/gallery/_components/PhotoGallery.tsx`, `Lightbox.tsx`), the
gallery content in `lib/content/gallery.ts`, and the home strip change in `app/page.tsx`, plus the navigation links. The
page has its own title, description and canonical through `pageMetadata`, its photos are in the server HTML, and it
inherits the site-wide noindex, which the project requires. No blocking finding. The most useful advisory is that photo
captions only exist in the DOM while the lightbox is open, so they are not crawlable content on the page.

## Findings

### [ADVISORY] Photo captions are not in the page HTML until a photo is opened

**File:** `app/gallery/_components/Lightbox.tsx:83`
**Area:** `apps/web` (public site)
**Criterion:** SEO
**Impact:** Small: one file for the lightbox, plus a caption line in the grid in `PhotoGallery.tsx`
**Decision:** Kit must decide whether captions should show on the grid, because that changes what visitors see.

The lightbox renders nothing but an empty `<dialog>` until a photo is opened (`{photo ? ... : null}`), so the captions
("Downward Dog, performed by the original rights holder.", and the rest in `lib/content/gallery.ts`) are not in the
server HTML and crawlers never see them. The alt text on each grid image still describes every photo, so the page
keeps its descriptive content. Captions are good copy and are the only text per photo that is not alt text. If Kit
wants them indexed, they need to be in the grid's server-rendered HTML, for example as a visually shown `<figcaption>`
inside each `<li>`, or as visually hidden text in the button. The site is noindex by design, so the ranking effect is
small; the case is for the copy to exist in the HTML at all.

**Suggested fix:**

```tsx
// PhotoGallery.tsx, inside each <li>, after the <button>
<p className="sr-only">{photo.caption}</p>
```

### [ADVISORY] Photos have no URLs of their own

**File:** `app/gallery/_components/PhotoGallery.tsx:31`
**Area:** `apps/web` (public site)
**Criterion:** SEO
**Impact:** Medium: each photo needs a route, a sitemap or robots decision, and tests
**Decision:** Kit must decide whether individual photos should have addresses (for example `/gallery/beagle-stretch`), which is beyond what the description asks for.

Photos open in a dialog on the same address, so search engines only see each one as a thumbnail in the grid, with its
alt text. That fits the description, which asks for a lightbox and no separate pages. Individual addresses would give
each photo its own indexable page and image search entry, but the site is noindex by design, so there is little to
gain now. Leave this as it is unless the site ever becomes indexable.

**Suggested fix:**

```text
No change now. If Kit decides individual photo pages are wanted, add app/gallery/[name]/page.tsx with its own
pageMetadata and list the routes in app/sitemap.ts.
```

## Pages reviewed

- `/gallery`: "Gallery · Nama-Stay" (noindex inherited from the root layout and `next.config.ts` X-Robots-Tag; canonical `/gallery`; description "Photographs from ordinary classes at Nama-Stay, a fictional yoga studio for dogs. Nobody was asked to pose.")
- `/` (home, changed strip and "See the full gallery" link): "Nama-Stay · Sit. Stay. Stretch." (absolute title, unchanged metadata)

Not in `app/sitemap.ts` on purpose: the project has no sitemap (`app/robots.ts` and `docs/engineering-conventions.md` say so), because the site is noindex. Not flagged.

## Working well

- The gallery page has its own title, description and canonical through `pageMetadata`, and the page is a single h1 ("The studio, mostly still") under a `header` with a `main` wrapper from the root layout.
- The grid is server-rendered: `PhotoGallery` starts with the lightbox closed, so all 12 photos with their alt text are in the HTML, and the page works without JavaScript. Every alt text describes what is in the photo.
