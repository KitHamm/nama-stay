Reviewer: security
Reviewed commit: 4491a495180e4b3a9aaf445245efd5486dbd76f4
Scope: full review since 0aaddd1ce6b46da2053a96f0ea40a72641899d6f
Blocking: 0
Advisory: 1

# Security review: Class booking, round 1

## Summary

I traced every new or changed entry point down to Prisma: `bookSession`, `cancelBooking` and `removeDog` in
`app/actions/`, `/book`, `/book/[id]` and `/account`, the timetable's Book links, and the sign-in return path. Each
action calls `requireOwner()` before any database call. Every read in `lib/dal/bookings.ts` takes the demo session and
owner from the session, and every write repeats the demo, owner, liveness and cutoff checks inside the write or its
locked transaction. So a client-sent session, booking or dog id from another demo or owner acts as missing, and no IDOR
was found. The only finding is a minor hardening point: the row locks in `bookSession` are taken before the demo-scope
check.

## Findings

### [ADVISORY] Row locks taken before the demo scope check

**File:** `app/actions/bookings.ts:L98`
**Area:** Server Actions (`app/actions/bookings.ts`, `app/actions/dogs.ts`)
**Criterion:** Security
**Impact:** Tiny: two SQL lines, no behaviour change

`SELECT 1 FROM "ClassSession" WHERE id = ${sessionId} FOR UPDATE` and the `"Dog"` lock at L106 run before the scoped
`findFirst`/`findMany`. A signed-in owner who somehow had another demo's session or dog id could hold a lock on that
row for the length of their own short transaction. It reveals nothing, because the outcome is still "missing" or
"unbookable". Ids are cuids, and the lock is released within milliseconds, so there is no practical attack. `removeDog`
(`app/actions/dogs.ts`) has the same pattern for `"Dog"`. Adding the scope to the lock makes these transactions touch
only rows the caller owns:

```ts
await tx.$queryRaw`SELECT 1 FROM "ClassSession" WHERE id = ${sessionId} AND "demoSessionId" = ${demoSessionId} FOR UPDATE`;
await tx.$queryRaw`SELECT 1 FROM "Dog" WHERE id = ANY(${dogIds}) AND "demoSessionId" = ${demoSessionId} AND "ownerUserId" = ${ownerUserId} ORDER BY id FOR UPDATE`;
```

## Working well

- `bookSession` never trusts the bound session id or the posted dog ids. It locks the session row, re-checks start
  time, ownership, liveness, already-booked dogs and capacity in one transaction, and the `(classSessionId, dogId)`
  unique index backs it up. `cancelBooking` puts the scope and the cutoff in the `deleteMany` itself.
- The flash cookie can be written by the client, so it is checked with Zod, and React renders it as text. The new
  "Continue where you left off" link goes through the existing `safeNextPath`, so it can't be used as an open redirect.
  Logs carry ids only, never dog, owner or class names.
