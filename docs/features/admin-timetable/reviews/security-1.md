Reviewer: security
Reviewed commit: 51ecfbfc30e65a19ddfee7cc8729a7229d3e1815
Scope: full review since a54a821bb9d4645b2fc1565ffc4cfc0e0d00b9a2
Blocking: 0
Advisory: 1

# Security review: Admin timetable, round 1

## Summary

I reviewed every new admin entry point: the pages `/admin`, `/admin/classes` and `/admin/sessions/[id]`, the Server
Actions in `app/actions/studio/class-types.ts`, `app/actions/studio/slots.ts` and `app/actions/attendance.ts`, and the
new DAL in `lib/dal/admin.ts`. I traced each one down to its Prisma and raw SQL calls. Every page calls
`requireAdminPage` and every action calls `requireAdmin()` before touching the database. Every read and write takes
`demoSessionId` from the session, and every id from the client is checked with `isRecordId` and then looked up inside
the admin's own demo. So neither an owner nor another demo's admin can read or change these rows. I found no blocking
issues. The only gap is that the caps count live rows only, so archived rows can keep piling up within one demo (advisory).

## Findings

### [ADVISORY] Archived slots and class types are not bounded by the caps

**File:** `app/actions/studio/slots.ts:L121`
**Area:** Server Actions (studio admin)
**Criterion:** Security
**Impact:** Small: one extra count per create action, plus a test

`MAX_LIVE_SLOTS` and `MAX_LIVE_CLASS_TYPES` count only rows where `archivedAt` is null. `removeSlot` archives a slot
instead of deleting it when booked or past sessions remain (L281-L286). So a scripted visitor can repeat this loop
as often as they like inside one demo: add a slot (about 4 sessions), book one of its sessions as the owner, remove
the slot (now archived). Each loop leaves a slot, its booked session and a booking behind. The same loop with class
types leaves archived class types. The description says the caps bound the admin's writes, but they don't bound the
total row count. The impact is low: the demo's data is deleted after 24 hours, demo creation is IP-limited, and each
loop takes several requests. A hard ceiling on all rows would make the "no rate limit beyond the caps" reasoning
hold fully. One option: in `createSlot`, also refuse when the demo's total slot count (archived included) passes a
generous limit, for example `MAX_LIVE_SLOTS * 5`:

```ts
// before
const live = await tx.weeklySlot.count({ where: { demoSessionId, archivedAt: null } });
if (live >= MAX_LIVE_SLOTS) return { ok: false, reason: "cap", response: err(SLOT_CAP_MESSAGE, "CONFLICT") };
// after
const [live, total] = await Promise.all([
	tx.weeklySlot.count({ where: { demoSessionId, archivedAt: null } }),
	tx.weeklySlot.count({ where: { demoSessionId } }),
]);
if (live >= MAX_LIVE_SLOTS || total >= MAX_TOTAL_SLOTS) return { ok: false, reason: "cap", response: err(SLOT_CAP_MESSAGE, "CONFLICT") };
```

Do the same in `createClassType` with a `MAX_TOTAL_CLASS_TYPES`.

## Working well

- Ownership is checked inside the transaction, against the session's demo: `checkSlot` re-reads the class type and
  the instructor with `demoSessionId` and `archivedAt: null`. `markAttendance` scopes its `bookingDog.findFirst` by
  `demoSessionId` before updating, and validates the client-sent mark against a fixed list before it reaches Prisma.
  A forged id from another demo gets the same NOT_FOUND as a made-up one.
- Raw SQL in `lib/admin/studio-locks.ts` and the `endsAt` update in `updateClassType` use only tagged-template
  parameters. The logs carry ids and fixed reason strings only, never admin-typed text, as the description asks.
