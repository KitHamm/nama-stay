Reviewer: seo
Reviewed commit: e57afd32659461eb1fd96ea774f53fa0bc0b6a81
Scope: re-review since aed74955b3c4db03005d080fa6d91ff8d0305386
Blocking: 0
Advisory: 0

# SEO review: gallery page, round 2

## Summary

Re-reviewed the diff since aed74955, which changes only client-side interaction: the shared modal hook and backdrop helper in `components/ui/useModalDialog.ts`, the `Dialog.tsx` and `Lightbox.tsx` wiring, the double-click guard in `Lightbox.tsx`, and the photo tile hover class in `PhotoGallery.tsx`. None of it touches metadata, routes, the sitemap or robots, headings, copy, alt text or the server-rendered grid, so the SEO position is unchanged. No new findings. The two advisories from round 1 (captions not in the HTML, photos without URLs) still stand and are not repeated here.

## Previous findings

- Round 1 had no blocking findings, so there is nothing to re-check.

## Findings

No findings.

## Pages reviewed

- `/gallery`: "Gallery · Nama-Stay" (noindex inherited from the root layout and `next.config.ts` X-Robots-Tag; canonical `/gallery`; unchanged from round 1)
- `/` (home, unchanged by this diff): "Nama-Stay · Sit. Stay. Stretch."

## Working well

- The hook extraction keeps the open state on the `<dialog>` element and sets no React state in the effect, so the server HTML of the gallery and of the admin dialogs is unchanged.
- The grid stays fully server-rendered with its alt text, and the hover lift is CSS only, so it adds no client-side content for crawlers to depend on.
