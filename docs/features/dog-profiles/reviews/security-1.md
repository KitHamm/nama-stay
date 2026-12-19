Reviewer: security
Reviewed commit: 67b96aa006010466b900b4c0b0b143ee2a833dcd
Scope: full review since 8a122f7c4a9c8e9a0510454d8be70b360f01d02d
Blocking: 0
Advisory: 0

# Security review: Dog profiles, round 1

## Summary

I reviewed the new entry points: the `/dogs`, `/dogs/new` and `/dogs/[id]/edit` pages and layout, the `createDog`,
`updateDog` and `removeDog` Server Actions in `app/actions/dogs.ts`, the reads in `lib/dal/dogs.ts`, the flash cookie
(`lib/dogs/flash.ts`, `DogFlash.tsx`), starter dogs in `lib/demo/create-demo-session.ts`, and the `requiredRole` change
in `lib/auth/landing.ts`. I traced each one through `lib/dal/index.ts` to Prisma. Every action calls `requireOwner()`
before it touches the database. Every read and write is scoped by `demoSessionId`, `ownerUserId` (both from the session)
and `removedAt: null` inside the query itself, so a dog id from another owner or demo, sent through the edit URL or by
calling the bound action directly, behaves exactly like a missing dog. I found nothing blocking.

## Findings

No findings.

## Working well

- Ownership is checked inside the write. `prisma.dog.update`/`delete` put the full scope in `where`, and P2025 maps to
  the same "no longer on your account" reply. Bound `dogId` arguments, which a client can tamper with, therefore can't
  reach another user's row, and ids can't be probed. `isDogId` also rejects non-string or over-long ids before Prisma
  sees them.
- The cap check runs under a parameterised `pg_advisory_xact_lock` in the same transaction as the insert. Together with
  hard deletes, this bounds what a script can write without a separate rate limit, as the description argues. The
  logs carry only user and dog ids, never the dog's name, breed or notes. The flash cookie is validated on read
  (known kind, name length capped) and shown as escaped React text.
