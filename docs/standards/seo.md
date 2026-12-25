# SEO on public pages

- Public, content-led sites treat **SEO as a first-class concern**: per-page `metadata`
  (unique `title` + `description`, `openGraph`, `twitter`), a `title.template` in the root layout,
  `metadataBase` from `NEXT_PUBLIC_SITE_URL`, `app/sitemap.ts` + `app/robots.ts` (add every new page to the
  sitemap), JSON-LD structured data where it applies, one `<h1>` per page with no skipped heading levels,
  and statically generated pages where possible. Auth-gated apps don't need this.
