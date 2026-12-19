Reviewer: security
Reviewed commit: 2796a6654bad6326a0a8a7fb5eef4d6128be71bb
Scope: re-review since f4835d830e4e1d3b2f7f5a39637b603c626acb81
Blocking: 0
Advisory: 0

# Security review: Demo inbox, round 3

## Summary

This round changes three files. `app/inbox/error.tsx` hides "Back to inbox" when the error is on `/inbox` itself, and
the unit test covers that. `proxy.ts` now uses an object matcher with `missing: [{ type: "header", key:
"next-router-prefetch" }]`, so link prefetches skip the auth proxy. The proxy change is the one that matters for
security. Anyone can send that header, so anyone can skip the proxy. That opens no gap: the proxy was only ever a
safety net (`auth.config.ts` `authorized`). Every protected page calls the DAL: the inbox pages use `requireUserPage`,
and the admin, account, dogs and book pages use the role page guards. The only route handler is NextAuth's own. Server
Actions also check through the DAL. I found nothing blocking or advisory.

## Previous findings

No blocking findings in round 2.

## Findings

No findings.

## Working well

- The proxy comment says why prefetches are skipped and that the DAL remains the boundary. This matches §6: skipping
  the proxy only drops an early redirect, never an authorization check.
- The error boundary still shows and logs nothing about the error. The new `usePathname` check only decides whether a
  link to the fixed `INBOX_PATH` appears.
