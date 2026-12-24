Reviewer: ui
Reviewed commit: b9f190c57e5f0800769ce9ff8904deea2f7476bf
Scope: full review since 77065692ff7b02aa4e9ebc1f34262dc001491e75
Blocking: 0
Advisory: 4

# UI design review: admin cancel session, round 1

## Summary

Reviewed the cancel button and confirmation on the admin session page, the cancelled state of that page, the shared
`CancelledBadge` and `CancelledAlert`, and the cancelled states on the timetable card, admin week card, booking page and
My bookings. The screens follow the design in `description.md` (no design files for this feature), use the kit's
`ConfirmDialog`, `AlertBanner`, `Badge` and `Card`, and use the existing tokens. Nothing blocks. The points worth a look
are small consistency gaps between the timetable card and the admin week card, and one duplicated message after a cancel.

## Findings

### [ADVISORY] Cancelled session stacks two banners after a cancel

**File:** `app/admin/sessions/[id]/page.tsx:112-113`
**Area:** `apps/dashboard` (the admin area of the Next.js app)
**Criterion:** UX
**Impact:** Small: one file, copy and placement, no behaviour change

After the cancel, the page shows the success notice "Session cancelled." (from `AdminNoticeArea`) and, directly below it,
the info banner "This session was cancelled." (`SESSION_WAS_CANCELLED_MESSAGE`). Both say the same thing one after the
other, and the page is then taller than it needs to be. The `description.md` asks for both the result message and the
cancelled notice, so this is a judgement call: either keep both and make the success notice the only one on the first
render, or drop the success notice when the page already reloads as cancelled. Check the wording against the
`description.md` "UI and content" section before changing it.

### [ADVISORY] Admin week card does not sink a cancelled session, the timetable card does

**File:** `app/admin/_components/AdminSessionLink.tsx:17`
**Area:** `apps/dashboard` (the admin week view)
**Criterion:** UI consistency
**Impact:** Tiny: one class expression, no behaviour change

The timetable card (`app/timetable/_components/SessionCard.tsx`) gives a cancelled session `bg-surface-sunken`, the same
as a full one. The admin week card only sinks started sessions (`past ? "bg-surface-sunken" : "bg-surface-raised"`), so
a cancelled session looks like an open one apart from its badge. Making the two cards match would mean treating
`session.cancelled` like `past` for the background, as the timetable does. This is advisory because the badge already
carries the state.

### [ADVISORY] Cancelled badge uses the warning tone that means "almost full"

**File:** `components/CancelledBadge.tsx:4` (and `components/ui/Badge.tsx` comment)
**Area:** `apps/web` and `apps/dashboard` (shared kit)
**Criterion:** UI consistency
**Impact:** Tiny: one line, no behaviour change

`CancelledBadge` uses `tone="warning"`, which the Badge comment now describes as "almost full" for session spots. A
session that is cancelled is not almost full, so the same amber on a timetable card, a week card and a booking row can
read as "nearly gone" rather than "gone". The state is written in words, so nothing is lost for a reader who sees the
word, and the comment in `Badge.tsx` records the choice. If the kit has a neutral or muted tone that reads as a final
state, a case for it is worth weighing against the shared "Full" badge (which is `muted`). Advisory only.

### [ADVISORY] My bookings uses a dash with hidden "None" in the Actions cell

**File:** `app/account/_components/UpcomingBookings.tsx` (the `row.cancelled` branch of the Actions cell)
**Area:** `apps/web` (the signed-in owner's account)
**Criterion:** UI consistency
**Impact:** Tiny: one cell, no behaviour change

A cancelled row shows a muted "–" with a screen-reader-only "None". No other table in the project uses a dash for an
empty cell: the admin attendee table writes a muted "None" in the notes column (`app/admin/sessions/[id]/page.tsx`
around line 147). Either write a muted "None" in the same way, or leave the cell empty if the row has no action to
show. Either is fine; the current form is a new pattern for a single cell.

## Working well

- `CancelledBadge` is one component reused on the timetable card, the admin week card, the booking summary, the owner's
  Upcoming and Past rows, so the cancelled word and tone are set in one place.
- `CancelledAlert` reuses `AlternativeSessions`, which was lifted out of `BookingPanel` unchanged, so the booking page's
  full and cancelled states share one list with the same heading and Book links.
- The admin cancel reuses `ConfirmDialog` with the `danger-quiet` trigger, and its "Cancelling…" pending label matches
  the owner's Cancel booking button, so the two destructive actions read the same.
