Reviewer: security
Reviewed commit: f7560f748d10faed170b01882cb36e2fd7556a37
Scope: re-review since b10b22305b42fc2b30182bc9423c78724225814d
Blocking: 0
Advisory: 0

# Security review: Class waitlist, round 4

## Summary

I reviewed the one code change since round 3, the delayed live-region announcement in `app/account/_components/BookingFlash.tsx`, and its tests in `__tests__/unit/app/account/page.test.tsx`. I followed it into `components/LiveStatus.tsx`, `lib/bookings/flash.ts` and `app/account/page.tsx`. It adds no entry point, query, cookie or logging, and exposes no new data. This was a code review only: I ran no tests and made no requests.

## Previous findings

None: round 3 had no blocking findings.

## Findings

No findings.

## Working well

- The announced text is the same Zod-checked message the banner shows, and React renders it as escaped text in `LiveStatusRegion`, so a tampered flash cookie can't inject markup through the new path.
- The cookie is still deleted in its own mount effect, separate from the 100 ms timer, so the delay doesn't keep the dog names in it any longer. The timer is cleared on unmount.
