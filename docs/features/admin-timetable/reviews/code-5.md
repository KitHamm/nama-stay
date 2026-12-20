Reviewer: code
Reviewed commit: bb8dfabd08d4706339b34e37c8a53b57e2481ea6
Scope: re-review since 88225e962ee6a124eb275d5c23842dac3fef236b
Blocking: 0
Advisory: 0

# Code review: admin-timetable, round 5

## Summary

The only code change since the last review is the new `weekWithinRange` describe block in `__tests__/unit/lib/admin/week.test.ts`, which answers feedback request 16. It covers every case the request lists, and each assertion would fail if the function's logic changed. Nothing in `lib/` changed and no existing test was touched.

## Previous findings

Round 4 had no blocking findings.

## Resolved advisories

- weekWithinRange has no unit test

## Findings

No findings.

## Against the description

- Feedback request 16 (unit tests for `weekWithinRange`): met. The tests cover a null range, a week wholly before the range, a week wholly after it, clipping at both edges, and a session exactly at `range.last` (`to` is last + 1ms). The test file also adds a case for a range that fully covers the week.
- All earlier requirements: unchanged since round 4.

## Working well

- The boundary test checks both that `to` equals last + 1ms and that `range.last` falls inside `[from, to)`. That pins the exclusive-end behaviour.
