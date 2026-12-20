Reviewer: ux
Reviewed commit: 2b49c7a30b7633f76297cc0be9d695690c17879e
Scope: re-review since a80c1c9ff26dbb1c87ec5dd8589bc82eac2b5cdc
Blocking: 0
Advisory: 0

# UX review: admin-timetable, round 3

## Summary

The only code change since the last review is one class in `app/admin/sessions/[id]/_components/AttendanceToggle.tsx`. The hover style is now `not-aria-pressed:enabled:hover:bg-brand-soft`, so disabled attendance buttons no longer light up on hover. This removes a misleading cue and breaks nothing: focus, pressed state and tap targets are unchanged.

## Previous findings

The previous UX review had no blocking findings.

## Findings

No findings.

## Journeys walked

- Mark attendance on a session: completes. Disabled buttons now stay flat on hover.
- Other journeys: unchanged since round 2.

## Working well

- The fix is one class and keeps the pressed-state styling intact.
