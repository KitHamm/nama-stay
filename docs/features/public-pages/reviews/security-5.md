Reviewer: security
Reviewed commit: c9b268b36bd6130c29796628e8486e9e0995e0c8
Scope: re-review since b8b75f166b47a2d8f859490accf2e20f8a63bc88
Blocking: 0
Advisory: 0

# Security review: public pages, round 5

## Summary

The diff since round 4 carries out Kit's round 3 requests 6 to 10. The one that matters for security is
`instrumentation.ts`. `onRequestError` now logs `request.path.split("?")[0]`, so query strings (and any token in them)
stay out of the error log. `__tests__/unit/instrumentation.test.ts` confirms that a `?token=` value never reaches the
logger. The other changes add no entry point, data read, user input or secret:

- `lib/auth/client-ip.ts`, `lib/auth/login-throttle.ts` and `authorize.test.ts`: the formatting is reverted, with no
  change in behaviour.
- `components/ui/Card.tsx`: a new `as` prop, limited to `"div" | "article"`.
- `app/classes/page.tsx` and `app/page.tsx`: markup only.
- `components/NavLinks.tsx`: classes only.
- `lib/site/metadata.ts`: a static Open Graph image and a Twitter card.

## Previous findings

Round 4 had no blocking findings.

## Resolved advisories

- Error log records the full request path, query string included

## Findings

No findings.

## Working well

- The new instrumentation test checks the whole logger call (`JSON.stringify(error.mock.calls)`) for the token value,
  not just the `path` field, so a later change that logs the raw path under another key would also fail it.
- `Card`'s `as` prop is a closed union rather than an arbitrary element type, so callers can't use it to render
  unexpected elements.
