Reviewer: security
Reviewed commit: 53418bf1349089cc36e681f0cda2c1d581a90e42
Scope: full review since 5a8de0afcf76d23282d5d6abf945d64014a84ab1
Blocking: 0
Advisory: 1

# Security review: Public pages, round 1

## Summary

I reviewed the new public pages (`app/page.tsx`, `app/classes`, `app/instructors`, `app/faq`, `app/demo-notice`,
`app/accessibility`), the new chrome (`components/SiteHeader.tsx`, `MobileMenu.tsx`, `NavLinks.tsx`, `SiteFooter.tsx`),
the error pages, `instrumentation.ts`, the `X-Robots-Tag` header in `next.config.ts`, and the Playwright tooling
(`playwright.config.ts`, `scripts/a11y-server.mjs`). No new endpoints or Server Actions are added. Studio reads go
through the existing `listClassTypes` and `listInstructors`, which scope by the server session's `demoSessionId` and
return the template without a database read when signed out, so one visitor can't see another demo's data. Error
pages show no details and the logger records no headers. One small advisory, on query strings in error logs.

## Findings

### [ADVISORY] Error log records the full request path, query string included

**File:** `instrumentation.ts:L15`
**Area:** `app` (server instrumentation)
**Criterion:** Security
**Impact:** Tiny: one line, no behaviour change

`onRequestError` logs `request.path`, which in Next.js includes the query string (for example `/sign-in?next=/admin`).
No route puts a secret in the URL today, so nothing leaks now. But if a later feature adds a token in the query
string (an email confirmation or magic link, say), it would be written to the server log on any error. Log only the
pathname:

```ts
// before
{ path: request.path, method: request.method, ... }
// after
{ path: request.path.split("?")[0], method: request.method, ... }
```

## Working well

- `lib/site/source-code.ts` accepts only an `https:` URL from `SOURCE_CODE_URL`, so a mistyped or hostile value
  can't put a `javascript:` link into the footer, Demo notice or Accessibility pages.
- `scripts/a11y-server.mjs` refuses any non-local database before running `DROP DATABASE`, and uses a database of its
  own, so the accessibility check can't wipe dev or shared data.
