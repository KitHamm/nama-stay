Reviewer: ui
Reviewed commit: f7560f748d10faed170b01882cb36e2fd7556a37
Scope: re-review since b10b22305b42fc2b30182bc9423c78724225814d
Blocking: 0
Advisory: 0

# UI review: class waitlist, round 4

## Summary

Reviewed the UI diff since round 3: `app/account/_components/BookingFlash.tsx` and its unit test in `__tests__/unit/app/account/page.test.tsx`. The change only alters when the text reaches the screen-reader live region (`components/LiveStatus.tsx`, which renders nothing visible and is `sr-only`). The visible `AlertBanner` markup, tone, spacing and wrapper are unchanged, so the screen looks exactly as it did in round 3. No UI finding.

## Previous findings

Round 3 had no blocking findings, so there is nothing to check.

## Resolved advisories

No advisory from earlier rounds was fixed or removed by this diff. The round 3 advisory on the "Your other dogs" heading (`app/book/[id]/page.tsx:47-48`) still stands and is untouched by this range, so it is not repeated here.

## Findings

No findings.

## Working well

- The flash fix stays in the component's behaviour and leaves the markup alone: the `AlertBanner` keeps `live={false}` and the live region is still the shared `LiveStatus`, so the visual design does not change for a fix that is about announcements.
- The unit test is updated to cover the timing of the announcement rather than the markup, so the UI contract (banner rendered once, tone and title as given) stays covered by the same assertions.
