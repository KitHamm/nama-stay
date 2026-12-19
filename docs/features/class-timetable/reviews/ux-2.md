Reviewer: ux
Reviewed commit: d865cddb5d8bce1205aa479b531368f264ca8fe7
Scope: re-review since e031e2164d1b06a5fcc1e0cd0ecfe18c65b13fce
Blocking: 0
Advisory: 1

# UX review: class-timetable, round 2

## Summary

I re-reviewed the changes since round 1 in `app/timetable/page.tsx`, `loading.tsx`, `layout.tsx` and `SessionCard.tsx`. The round 1 review had no blocking findings. The two UI advisories were fixed: the page now has a polite live region with the result count, and the seven-column layout starts at `xl` (1280px) instead of `lg`. Nothing new is blocking. One new advisory covers how reliably the live region is announced.

## Previous findings

No blocking findings in round 1.

## Resolved advisories

- Timetable > change the class filter: screen reader users get no announcement that the results changed
- Timetable > view at 1024px: seven columns are narrow for the cards

## Findings

### [ADVISORY] Timetable > change the class filter: the new live region may not be announced

**File:** `app/timetable/page.tsx:34`
**Area:** `app/timetable` (public site)
**Criterion:** Accessibility
**Impact:** Small: render the region in the layout, or confirm it with a screen reader

The `<p aria-live="polite">` is rendered with its text already in it, inside the page that replaces the loading skeleton. Screen readers announce changes to a live region that is already in the page. A region that is inserted along with its content is often not announced. The summary may stay silent in some screen reader and browser pairs. A more reliable pattern is an empty, always-mounted region in `layout.tsx`, or the count in a heading that is linked to the results. I could not test this with a screen reader, so it is advisory.

## Journeys walked

- Visitor opens the timetable and sees the week: completes. The layout is one column up to 1279px, two-card rows from `md`, and seven columns from `xl`.
- Filter by class, with and without JS: completes. Unchanged from round 1, and the summary text now names the filter.
- Filter with no matches, and an empty week: completes. The empty states are unchanged.
- Loading: completes. The skeleton now matches the real layout, with the same breakpoints and card heights, so the page does not jump.
- Phone at 375px: completes. It is a single column with no new overflow.
- Keyboard: completes. The controls are unchanged, and the live region is not focusable.
- Owner, admin and expired-demo paths: complete. The DAL change only adds a per-request cache for `listClassTypes`, and the demo-session scoping is unchanged.

## Working well

- The skeleton in `loading.tsx` copies the real breakpoints and card heights, so the layout does not shift when the week arrives.
- Moving `SPOTS_TONE` into `lib/studio/timetable.ts` removes a layout-to-component import, with no change in behaviour.
