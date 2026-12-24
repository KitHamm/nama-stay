Reviewer: ui
Reviewed commit: 9c18d1daeb8f8a5a67450e9147c22632164ebe90
Scope: re-review since 04ff8c75da1e6aec51a0cd00e969c0f1d6a6d8be
Blocking: 0
Advisory: 0

# UI review: class waitlist, round 2

## Summary

The diff since round 1 touches no components, pages or stylesheets. It changes only `lib/admin/studio-rules.ts` (the capacity refusal sentence, now "has 8 spots booked or held"), `lib/waitlist/expire-holds.ts` (a server-side clock read) and their tests. The capacity sentence is plain copy with no new markup, so no UI-kit, token or state question arises. The four round-1 advisories (`app/admin/sessions/[id]/page.tsx` status and caption, `app/book/_components/HeldSpotPanel.tsx` button label, and the stacked booking forms on `app/book/[id]/page.tsx`) are untouched by this diff and still stand.

## Previous findings

Round 1 had no blocking findings, so there is nothing to check.

## Resolved advisories

No round-1 advisory's code was changed by this diff, so none is resolved.

## Findings

No findings.

## Working well

- The capacity change in `lib/admin/studio-rules.ts` keeps the same function signature and the singular case ("1 spot"), so the one admin message reads correctly at both counts without any new markup.
