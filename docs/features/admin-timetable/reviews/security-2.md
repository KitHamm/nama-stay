Reviewer: security
Reviewed commit: a80c1c9ff26dbb1c87ec5dd8589bc82eac2b5cdc
Scope: re-review since 51ecfbfc30e65a19ddfee7cc8729a7229d3e1815
Blocking: 0
Advisory: 0

# Security review: Admin timetable, round 2

## Summary

I reviewed the round 1 changes. The main one for security is the new total-row ceilings in `createSlot`
(`app/actions/studio/slots.ts`) and `createClassType` (`app/actions/studio/class-types.ts`), with
`MAX_TOTAL_SLOTS` and `MAX_TOTAL_CLASS_TYPES` in `lib/admin/studio-rules.ts`. Both count every row in the demo,
archived ones included. Both run inside the transaction under `lockStudio`, so parallel requests can't race past
them, and both are scoped by the session's `demoSessionId`. The other changes are UI work (moving slot Remove into
the dialog, the kit `Checkbox`, a try/catch in `AttendanceToggle`, the error boundary heading) and a shared
`lib/admin/studio-outcome.ts`. None of them changes an auth check or what a query selects. I found nothing new.

## Previous findings

No blocking findings in round 1.

## Resolved advisories

- Archived slots and class types are not bounded by the caps

## Findings

No findings.

## Working well

- The total ceilings are checked after the studio lock and before any write. Their messages don't tell the user to
  "Remove one", which would not free any room under these ceilings.
- Moving Remove into `SlotForm` still calls the same `removeSlot` action, and that action still checks `requireAdmin`,
  `isRecordId` and demo-scoped ownership. The error boundary still shows and logs nothing about the error.
