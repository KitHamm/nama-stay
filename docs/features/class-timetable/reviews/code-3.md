Reviewer: code
Reviewed commit: 831ceaf163f6af093fef8a3f55cddf8cfffaeaa0
Scope: re-review since d865cddb5d8bce1205aa479b531368f264ca8fe7
Blocking: 0
Advisory: 0

# Code review: class-timetable, round 3

## Summary

I reviewed the change since the last round. It moves the results announcement into an always-mounted live region. The region is `TimetableStatusRegion` in `app/timetable/_components/TimetableStatus.tsx`, and `app/timetable/layout.tsx` wraps its children in it. The page now renders `TimetableSummary`, which pushes its text up through context. This answers feedback item 8. I found no problems.

## Previous findings

No blocking findings in earlier rounds.

## Resolved advisories

- Class types are fetched twice per request
- Spots tone map lives in a route component and is imported by the layout

## Findings

No findings.

## Against the description

- Announce the result when the filter changes (feedback item 8): met. The live region is empty and mounted in the layout. The summary changes inside it when the page under the loading boundary renders.
- All earlier requirements: unchanged by this diff.

## Working well

- The client boundary is small. The layout stays a Server Component, and only the status region and the setter are client code.
- The new test renders the page inside the region, as the layout does. A second test checks that the same live region node is kept when the text changes.
