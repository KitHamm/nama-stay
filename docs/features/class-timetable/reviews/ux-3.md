Reviewer: ux
Reviewed commit: 831ceaf163f6af093fef8a3f55cddf8cfffaeaa0
Scope: re-review since d865cddb5d8bce1205aa479b531368f264ca8fe7
Blocking: 0
Advisory: 0

# UX review: class-timetable, round 3

## Summary

I re-reviewed the live-region change: `app/timetable/_components/TimetableStatus.tsx` (new), `layout.tsx` and `page.tsx`. The results summary now goes to an empty `aria-live="polite"` paragraph in the layout, above the page's loading boundary. That paragraph stays mounted while the week is swapped. This fixes the round 2 advisory. I found nothing new.

## Previous findings

No blocking findings in round 2.

## Resolved advisories

- Timetable > change the class filter: the new live region may not be announced

## Findings

No findings.

## Journeys walked

- Visitor opens the timetable and sees the week: completes. The summary is empty on the server render and filled in by an effect, so there is no visible change.
- Filter by class, with and without JS: completes. The layout and its live region persist, and the text changes to the new count.
- Filter with no matches, and an empty week: completes. The empty states are unchanged, and the zero count is announced.
- Loading: completes. The skeleton is unchanged, and the region is outside it.
- Phone at 375px: completes. The region is `sr-only`, so it adds no layout.
- Keyboard and screen reader: completes. The region is not focusable and is announced politely.

## Working well

- The always-mounted live region with text changing inside it is the reliable way to get the announcement spoken.
- The new test renders the page inside the region as the layout does, and checks that the same element is kept when the text changes.
