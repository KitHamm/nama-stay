Reviewer: seo
Reviewed commit: 17aee9b9669dfef42b039407a8fb88dbd09ffe59
Scope: re-review since 5e12739dd39e7d10c952b99b61a6093d56b0ccb6
Blocking: 0
Advisory: 0

# SEO review: contact-form, round 2

## Summary

Re-reviewed the changes since round 1: `app/contact/page.tsx` (now renders a LocalBusiness JSON-LD script from
`studioStructuredData()` in `lib/content/contact.ts`), `app/contact/_components/ContactForm.tsx` (the "Send another
message" round reset), `app/contact/_components/StudioDetails.tsx` (spacing only), and the header and drawer changes in
`components/SiteHeader.tsx` and `components/MobileMenu.tsx`. The site stays noindex (root layout `robots`, the
`X-Robots-Tag` header in `next.config.ts`, and no sitemap), so nothing new needs indexing. The round 1 advisory on
structured data is implemented, and the JSON-LD matches the visible address, hours, email and phone. No new findings.

## Resolved advisories

- No LocalBusiness structured data for the studio details

## Findings

No findings.

## Pages reviewed

- `/contact`: "Contact · Nama-Stay" (title and description from `pageMetadata`, canonical `/contact`, with the
  LocalBusiness JSON-LD added this round)
- `/faq`: "FAQ · Nama-Stay" (unchanged this round)

## Working well

- The JSON-LD escapes `<` as `\u003c` before it goes into the script tag, and it is built from `STUDIO_DETAILS`, so the
  structured data and the visible studio details cannot drift apart.
- The "Send another message" button is a real `Button` inside the form's round, and the round remount gives each message a
  fresh action state while keeping the name and address, with no change to the page's metadata or links.
