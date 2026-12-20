Reviewer: seo
Reviewed commit: 5e12739dd39e7d10c952b99b61a6093d56b0ccb6
Scope: full review since ba39a2657d700405655e938edf50bf110611e4c4
Blocking: 0
Advisory: 1

# SEO review: contact-form, round 1

## Summary

Reviewed the new `/contact` page (`app/contact/page.tsx`, `app/contact/_components/StudioDetails.tsx`), the changed
`app/faq/page.tsx` and `lib/content/faq.tsx` (the "Another question?" card), and the nav and footer link changes in
`lib/site/navigation.ts`. `/contact` has a unique title and description through `pageMetadata`, a canonical URL, Open
Graph and Twitter fields, and one `h1`. The site is noindex by design (root layout `robots`, the `X-Robots-Tag` header
in `next.config.ts`, and no sitemap in `app/robots.ts`), so the new page is correctly not indexable and needs no
sitemap entry. The only finding is advisory: no structured data for the studio details.

## Findings

### [ADVISORY] No LocalBusiness structured data for the studio details

**File:** `app/contact/page.tsx:20`
**Area:** `apps/web` (public site)
**Criterion:** SEO
**Impact:** Small: one file

The aside in `app/contact/_components/StudioDetails.tsx` shows the studio's address, opening hours, email and phone,
which is the content JSON-LD `LocalBusiness` describes well. No page in the project emits JSON-LD yet, and the site is
noindex by design (`docs/project-description.md`, SEO section), so the benefit is small. It would fit the project's
stated aim to show basic SEO hygiene. If added, render one `<script type="application/ld+json">` from
`STUDIO_DETAILS` in `lib/content/contact.ts` on `/contact`, with `name`, `email`, `telephone`, `openingHours` and a
`PostalAddress`, matching the visible text. Keep the fictional marking (`(fictional)`) in the name or address so the
data does not claim a real business.

**Suggested fix:**

```tsx
// before
<StudioDetails />

// after (in app/contact/page.tsx, with a helper that returns the object for STUDIO_DETAILS)
<script
	type="application/ld+json"
	dangerouslySetInnerHTML={{ __html: JSON.stringify(studioJsonLd()) }}
/>
<StudioDetails />
```

## Pages reviewed

- `/contact`: "Contact · Nama-Stay" (title from `pageMetadata`, description "Write to the Nama-Stay studio about a class,
  a nervous dog or a very large one. The studio's address, hours and details.", canonical `/contact`)
- `/faq`: "FAQ · Nama-Stay" (changed: adds the "Another question?" card linking to `/contact`; metadata unchanged)

## Working well

- `/contact` sets its metadata through `pageMetadata` like the other public pages, so the title template, canonical,
  Open Graph image and `summary_large_image` Twitter card come with it, and the title and description are unique.
- The page's copy, the studio details and the sign-in prompt are rendered on the server. Only the form itself is a
  client component, and the "Another question?" card and nav links are real `<Link>`/`ButtonLink` elements.
