Reviewer: ui
Reviewed commit: 04ff8c75da1e6aec51a0cd00e969c0f1d6a6d8be
Scope: full review since 07a016556b66bb5e0f69544f6fb54c5c4f90a560
Blocking: 0
Advisory: 4

# UI review: class waitlist, round 1

## Summary

Reviewed the waitlist UI against the kit and the screens it sits beside: the booking page (`app/book/_components/BookingPanel.tsx`, `DogCheckbox.tsx`, the new `HeldSpotPanel.tsx`), the timetable card (`app/timetable/_components/SessionCard.tsx`), My bookings (`app/account/_components/WaitlistTable.tsx`, `app/account/page.tsx`) and the admin session page (`app/admin/sessions/[id]/page.tsx`). The feature reuses `Card`, `DataTable`, `ConfirmDialog`, `AlertBanner`, `Badge` and `ButtonLink` without one-off styling, and every control has its sr-only context and a pending state. The main finding is that the admin waitlist table drifts from the owner's waitlist table in its status treatment and caption, so the same data reads differently on the two screens.

## Findings

### [ADVISORY] Admin waitlist status is plain text, owner's waitlist uses a Badge

**File:** `app/admin/sessions/[id]/page.tsx:L168`
**Area:** Single app (Next.js), admin session page
**Criterion:** UI consistency
**Impact:** Tiny: one cell changes, no behaviour change

The owner's My bookings table shows the held or waiting state as a `Badge` (`tone="warning"` for a held spot, `tone="muted"` for a place in line) in `app/account/_components/WaitlistTable.tsx`. The admin waitlist table renders the same state as bare text ("Waiting" or "Held until ..."). The Upcoming and Past tables use a `Badge` for their status column too. Wrapping the admin status in the same `Badge` with the same tones would make the two screens read as one feature.

**Suggested fix:**

```tsx
// before
<DataCell label="Status">
	{row.heldUntil === null ? "Waiting" : `Held until ${deadlineLabel(row.heldUntil, now)}`}
</DataCell>

// after
<DataCell label="Status">
	<Badge tone={row.heldUntil === null ? "muted" : "warning"}>
		{row.heldUntil === null ? "Waiting" : `Held until ${deadlineLabel(row.heldUntil, now)}`}
	</Badge>
</DataCell>
```

Import `Badge` from `@/components/ui/Badge`.

### [ADVISORY] Two tables on the admin session page disagree on whether the caption shows

**File:** `app/admin/sessions/[id]/page.tsx` (the `DataTable` with `caption="Waitlist"`, below the attendees table)
**Area:** Single app (Next.js), admin session page
**Criterion:** UI consistency
**Impact:** Tiny: one prop, no behaviour change

The attendees table on this page uses `captionHidden`, so its caption is for screen readers only. The new waitlist table on the same page has a visible "Waitlist" caption and no `captionHidden`. Two stacked tables on one screen should carry their captions the same way. Either give the waitlist `captionHidden` as well (the table sits under its own `mt-10` gap, so the heading is not needed visually), or make both visible; the owner's My bookings tables show visible captions, so a visible pair would also be acceptable if the attendees caption is changed to match.

**Suggested fix:**

```tsx
// before
<DataTable
	caption="Waitlist"
	columns={[{ label: "Place" }, { label: "Owner" }, { label: "Dog" }, { label: "Status" }]}
>

// after
<DataTable
	caption="Waitlist"
	captionHidden
	columns={[{ label: "Place" }, { label: "Owner" }, { label: "Dog" }, { label: "Status" }]}
>
```

### [ADVISORY] The held spot is "Claim spot" on the timetable and My bookings, "Book" in the panel

**File:** `app/book/_components/HeldSpotPanel.tsx:L106`
**Area:** Single app (Next.js), booking page
**Criterion:** UI consistency
**Impact:** Tiny: one string, no behaviour change

`SessionCard` (`app/timetable/_components/SessionCard.tsx`) and `WaitlistTable` both label the held spot's action "Claim spot", but the submit button in `HeldSpotPanel` reads "Book" (and "Booking…" while pending). The panel's wording follows the "Book or decline it here" line of the spot-held email, so either side could move. Picking one verb for the same action across the three surfaces would stop a user wondering whether the panel is a different action from the card they pressed. If "Book" is kept on purpose, it is worth a note in the plan so the next reviewer does not raise it again.

**Suggested fix:**

```tsx
// before
{claiming ? "Booking…" : "Book"}

// after (if the panel should match the card)
{claiming ? "Claiming…" : "Claim spot"}
```

### [ADVISORY] Two booking forms stacked under the held card

**File:** `app/book/[id]/page.tsx` (the `HeldSpotPanel` wrapping `BookingPanel`)
**Area:** Single app (Next.js), booking page
**Criterion:** UX
**Impact:** Small: one file, needs a check on the held-plus-other-dogs case

When the owner has a held spot and another dog that is not held, the page shows the emphasised held card ("A spot is held for ...", Book and Decline), then directly below it the ordinary booking form with its own "Which dogs are coming?" checklist and "Confirm booking" button. Both forms list the same owner's dogs, so the page has two competing primary actions and two dog pickers. The one-card-per-page emphasis that `Card emphasis` is meant for is then shared with a second form. Consider a visible divider or a short heading above the booking form (for example "Book another dog") so the held card's Book reads as the page's main action. This is a judgement call on hierarchy, not a breach of the kit.

**Suggested fix:**

```tsx
// after, in app/book/[id]/page.tsx, inside HeldSpotPanel's children
<div className="grid gap-3">
	<h2 className="text-xl">Book another dog</h2>
	<BookingPanel ... />
</div>
```

## Working well

- `HeldSpotPanel` uses `Card as="section" emphasis` with the `text-2xl` heading, the same pattern as `BookingSummary`, and reuses `DogCheckbox`, `ConfirmDialog` (`danger-quiet` trigger, as in `CancelBookingButton`) and `ResponseAlert`, so no new button or input styling was added.
- Every repeated action carries its screen-reader context (the timetable card, the held Book, the Leave and Claim spot buttons on My bookings, the admin cancel), and the Leave button uses the same `danger-quiet` variant as the existing cancel triggers, with a `Leaving…` pending label.
