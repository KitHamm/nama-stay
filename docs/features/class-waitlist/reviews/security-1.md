Reviewer: security
Reviewed commit: 04ff8c75da1e6aec51a0cd00e969c0f1d6a6d8be
Scope: full review since 07a016556b66bb5e0f69544f6fb54c5c4f90a560
Blocking: 0
Advisory: 0

# Security review: Class waitlist, round 1

## Summary

I traced every new or changed entry point to the database: the four actions in `app/actions/waitlist.ts`, `cancelBookingAsStudio` in `app/actions/studio/bookings.ts`, the changed booking, dog, class type and slot actions, the waitlist reads in `lib/dal/`, and `POST /api/maintenance/expire-holds`. I found no way to read or change another demo's or owner's data, to claim a spot without a live hold, or to run the job without its secret. This was a code review only: I ran no tests and tried no requests against a running app.

## Findings

No findings.

## Working well

- `claimSpots` decides from the owner's own entries with `holdExpiresAt` after the server's `now`, read under the session lock. The client's `until:<dogId>` field only chooses the wording of a refusal, so forging it gains nothing.
- `leaveWaitlist`, `cancelBooking` and `cancelBookingAsStudio` look the record up with the signed-in scope, lock the session, then read it again with the same scope before deleting. Another demo's id gets the same answer as a missing one.
- `app/api/maintenance/expire-holds/route.ts` reuses `checkMaintenanceAuth` (constant-time comparison, refuses when the secret is unset or short), exports only POST, and returns a bare 401 or 500. The documented nginx rule covers the whole `/api/maintenance/` prefix.
- The new log calls pass ids and counts, not dog or owner names, and waitlist rows cascade with the demo session, so the purge removes them.
