Reviewer: ui
Reviewed commit: 2796a6654bad6326a0a8a7fb5eef4d6128be71bb
Scope: re-review since f4835d830e4e1d3b2f7f5a39637b603c626acb81
Blocking: 0
Advisory: 1

# UI review: demo inbox, round 3

## Summary

I re-reviewed the three code changes since round 2: `app/inbox/error.tsx`, `proxy.ts` and `__tests__/unit/app/inbox/page.test.tsx`. The change in `app/inbox/error.tsx` hides the "Back to inbox" link on the inbox list, which fixes the round 2 advisory on that link, and the inbox error state keeps the same alert and button row as before. The `proxy.ts` change is routing only and has no UI effect. The one remaining finding is that the description's error-state line still says the alert has "Back to inbox", which no longer matches the list view.

## Resolved advisories

- "Back to inbox" on the inbox error state points back at the same page

## Findings

### [ADVISORY] Description error-state line still lists "Back to inbox" on the list

**File:** `docs/features/demo-inbox/description.md:48`
**Area:** docs (feature description, When something goes wrong)
**Criterion:** UI consistency
**Impact:** Tiny: one line in the description, no code change

Line 48 says the inbox error alert shows "Try again" and "Back to inbox". After round 3 the build shows "Back to inbox" only on a message page (`app/inbox/error.tsx:25`, gated on `onInbox`). On `/inbox` the alert shows "Try again" alone, which is the behaviour Kit asked for in feedback item 9. The UI is right, but the written record now describes the list state wrongly, so a later reviewer could take the missing link for a regression. Suggested fix: change the line to "Inbox can't load: error alert "We could not load this page." with "Try again"; on a message page also "Back to inbox"."

## Working well

- `app/inbox/error.tsx` keeps the `Button` and `ButtonLink` pair in the same `flex flex-wrap gap-3` row with the same `secondary` and `sm` variants, so the alert's button row looks the same with one button or two.
- `__tests__/unit/app/inbox/page.test.tsx` covers both branches of the new link (message page shows it, list page does not), so the conditional cannot drift from the design without a failing test.
