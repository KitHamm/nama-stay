Reviewer: security
Reviewed commit: b10b22305b42fc2b30182bc9423c78724225814d
Scope: re-review since 9c18d1daeb8f8a5a67450e9147c22632164ebe90
Blocking: 0
Advisory: 0

# Security review: Class waitlist, round 3

## Summary

I reviewed the feedback round 1 changes: the shared `lib/bookings/live-dogs.ts` and `lib/bookings/booking-writes.ts`, their callers in `app/actions/bookings.ts` and `app/actions/waitlist.ts`, the narrowed `removeDog` result, the shared `HELD_SPOT_WHERE`, the flash nonce, and the UI and test changes. The refactor keeps every authorisation check, lock and row-level scope, and the diff adds no entry point and exposes no new data. This was a code review only: I ran no tests and made no requests.

## Previous findings

None: round 2 had no blocking findings.

## Findings

No findings.

## Working well

- `lockLiveDogs` applies `demoSessionId`, `ownerUserId` and `removedAt: null` in one place, and `bookSession`, `joinWaitlist` and `claimSpots` all still refuse when it returns fewer dogs than were sent. Another owner's dog id is refused in all three.
- `createBooking` and `sendBookingConfirmation` live in `server-only` modules, not `"use server"` files, so a client can't call them directly. Their owner and demo ids come from `requireOwner()`.
- The flash cookie's nonce is random, holds no personal data and is dropped by the Zod parse in `lib/bookings/flash.ts`. On My bookings the raw cookie value is used only as a React key, so a tampered cookie still shows nothing unless it passes the schema.
