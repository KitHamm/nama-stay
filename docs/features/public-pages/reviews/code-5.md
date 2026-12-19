Reviewer: code
Reviewed commit: c9b268b36bd6130c29796628e8486e9e0995e0c8
Scope: re-review since b8b75f166b47a2d8f859490accf2e20f8a63bc88
Blocking: 0
Advisory: 0

# Code review: public-pages, round 5

## Summary

Reviewed the round 3 requests (items 6 to 11 in `feedback.md`): the auth file reformatting revert, `Card` with `as`, the home h1 text, the preview image metadata, the query-free error log, and the flat current-link underline in `components/NavLinks.tsx`. Each does what was asked, with no regressions I could find, and the new tests cover the behaviour. No new findings.

## Previous findings

Round 4 had no blocking findings.

## Findings

No findings.

## Against the description

- Request 6 (revert unrelated reformatting): met. `client-ip.ts`, `login-throttle.ts` and `authorize.test.ts` are back to their earlier form. The test change reverts formatting only and is a requested one.
- Request 7 (reuse `Card`, drop duplicate duration): met. `Card` takes `as="div" | "article"`, and `app/classes/page.tsx` uses it. The duration now appears once, in the Duration row.
- Request 8 (home h1 text): met. An `sr-only` span inside the h1 carries the tagline.
- Request 9 (preview image and Twitter card): met in `lib/site/metadata.ts`.
- Request 10 (no query string in the error log): met in `instrumentation.ts`.
- Request 11 (flat current-link underline): met. The current link gets an `after:` bar and every link keeps the pill shape.

## Working well

- `Card` gained a narrow `as` union, not a free-form polymorphic prop, and the existing props and spread are unchanged.
- The round 3 changes each came with a test in the same change.
