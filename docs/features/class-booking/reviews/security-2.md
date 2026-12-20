Reviewer: security
Reviewed commit: 9fefe2a9448d2ce18f3ab3fba1603ecae888d721
Scope: re-review since 4491a495180e4b3a9aaf445245efd5486dbd76f4
Blocking: 0
Advisory: 0

# Security review: Class booking, round 2

## Summary

I re-reviewed the round-1 fixes in `app/actions/bookings.ts`, `app/actions/dogs.ts`, `app/account/_components/UpcomingBookings.tsx`, `app/book/_components/BookingPanel.tsx`, `BookingSummary.tsx`, `app/timetable/_components/SessionCard.tsx`, `components/ui/Button.tsx` and `components/ui/Card.tsx`. The `FOR UPDATE` locks in `bookSession` and `removeDog` now include the demo session (and, for dogs, the owner) scope, still as tagged-template parameters, so the transactions lock only rows the caller owns. The other changes are presentational or tidy-ups and don't change any trust boundary. I found nothing new.

## Previous findings

No blocking findings in round 1.

## Resolved advisories

- Row locks taken before the demo scope check

## Findings

No findings.

## Working well

- The new cancel-failure line in `UpcomingBookings.tsx` takes the booking's `context` from the owner's own server-scoped rows, matched by the id the client already held, and renders it as React text, so it can't name another owner's booking or inject markup.
- In `removeDog`, the new `upcoming.length > 0` guard sits after the scoped `findFirst` ownership check, so skipping the deletes can't let a request get past that check.
