Reviewer: ux
Reviewed commit: b9f190c57e5f0800769ce9ff8904deea2f7476bf
Scope: full review since 77065692ff7b02aa4e9ebc1f34262dc001491e75
Blocking: 0
Advisory: 2

# UX review: admin cancel session, round 1

## Summary

I walked the admin and owner journeys and the failure cases in `description.md` through the admin session page, week view, timetable card, booking page, My bookings and the refusing Server Actions. This was a code reading; nothing was run or viewed in a browser. All journeys complete, and the two findings are layout polish on the cancelled row in `app/account/_components/UpcomingBookings.tsx`.

## Findings

### [ADVISORY] Owner finds out > My bookings: the Cancelled badge can crowd the Class cell

**File:** `app/account/_components/UpcomingBookings.tsx:L64`
**Area:** My bookings (`app/account`)
**Criterion:** UI consistency
**Impact:** Tiny: one wrapper element, no behaviour change

The class name, "Owner joins" and "Cancelled" are direct children of the cell. Below `md` the cell is a non-wrapping flex row with a 7rem label and `gap-3`, so for an owner-attends class at 375px the three items get roughly 155px and are likely to be squeezed or spill past the card's padding (estimated from the classes, not measured). From `md` up there is no whitespace or gap between the two badges, so they touch.

Wrap the three in one element that can wrap:

```tsx
<span className="flex min-w-0 flex-wrap items-center gap-1.5">
	<strong>{row.className}</strong>
	{row.ownerAttends ? <Badge tone="accent">Owner joins</Badge> : null}
	{row.cancelled ? <CancelledBadge /> : null}
</span>
```

### [ADVISORY] Owner finds out > My bookings on a phone: the cancelled card ends in a lone dash

**File:** `app/account/_components/UpcomingBookings.tsx:L76`
**Area:** My bookings (`app/account`)
**Criterion:** UX
**Impact:** Tiny: one line

On desktop the dash fills the empty Actions column. Below `md` the actions cell has no column label but keeps its divider and padding, so a cancelled booking's card ends with a rule and an unexplained "–". Replace the dash and its hidden "None" with visible text that reads on both sizes:

```tsx
// before
<span aria-hidden="true" className="text-ink-muted">–</span>
<span className="sr-only">None</span>
// after
<span className="text-ink-muted">No actions</span>
```

## Journeys walked

- Admin cancels a session (week view, session page, dialog, result, read-only page, week card): completes. The notice stays mounted and takes focus after the page re-renders as cancelled.
- Admin, session started or already cancelled in another tab, limit reached, or server failure: completes, with a message for each and the page brought up to date where the action revalidates.
- Owner finds out (inbox email, timetable card, My bookings Upcoming then Past, Waitlist table): completes.
- Owner on an old link or a stale page (book, join, claim, decline, cancel): completes. The booking page shows the notice with other sessions or the timetable link, and stale actions answer with the cancelled message.
- Signed-out visitor: the signed-out timetable is unchanged, and the booking page a slot link resolves to shows the notice when that session is cancelled.

## Working well

- `AdminNoticeArea` with `placed` lets the header button show its result below the header without losing the message when the button unmounts.
- The dead ends are covered: a cancelled booking page always offers other sessions or the timetable, including when a claim or booking discovers the cancellation mid-flow.
