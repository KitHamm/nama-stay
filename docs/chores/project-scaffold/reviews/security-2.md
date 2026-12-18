Reviewer: security
Reviewed commit: 4457fc7d634139cc775c8ea26d65dca532e3ddcc
Scope: re-review since 87cef1b4184c742d1c6d3582e7966145d0f5d618
Blocking: 0
Advisory: 0

# Security review: project scaffold, round 2

## Summary

I reviewed the changes to `auth.ts`, `auth.config.ts`, `types/next-auth.d.ts`, the new `lib/auth/authorize.ts`, and the
new and changed unit tests. The `jwt` callback now checks the account against the database again every 5 minutes. It
returns `null` for a deleted user or a token with no identity. In `@auth/core` 0.41.3 (`lib/actions/session.js`), a
`null` return clears the session cookie and returns no session body, so `auth()` reads as signed out. This is the clean
sign-out Kit asked for (feedback 6). `session` no longer throws. Without an identity it returns only `{ expires }`, and
the DAL's `if (!session?.user)` check then returns `NOT_AUTHORIZED`. I found nothing new.

## Previous findings

There were no blocking findings in round 1.

## Resolved advisories

- `jwt` callback never re-checks the account against the database
- Credential inputs have no maximum length

## Findings

No findings.

## Working well

- The protected-path check in `auth.config.ts` now matches whole path segments (`/^\/(account|admin)(\/|$)/`), so the
  proxy safety net can't be confused by paths like `/administration`. Tokens with no `checkedAt` are checked straight
  away rather than trusted. The role from the database replaces the one in the token, so a demoted admin loses access
  within 5 minutes.
- `lib/auth/authorize.ts` keeps the dummy-hash compare for unknown emails and the generic `null` result. It also caps
  email at 254 and password at 128 characters before any bcrypt work. The tests cover both caps, including the
  128-character limit itself.
