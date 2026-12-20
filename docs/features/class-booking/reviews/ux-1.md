Reviewer: ux
Reviewed commit: 4491a495180e4b3a9aaf445245efd5486dbd76f4
Scope: full review since 0aaddd1ce6b46da2053a96f0ea40a72641899d6f
Blocking: 0
Advisory: 3

# UX review: class-booking, round 1

## Summary

I walked the owner, signed-out visitor and admin journeys through `app/book/**`, `app/account/**`, `app/timetable/**`, `app/actions/bookings.ts` and the sign-in return path. Every journey in `description.md` completes. All the refusal states exist (full, started, too many, unbookable, no dogs, already cancelled, load error), the selection is kept after a refusal, and Cancel confirms first. I found nothing that blocks. The advisories are small accessibility and wording points.

## Findings

### [ADVISORY] Book a session > failed submit: the error alert isn't tied to the checklist

**File:** `app/book/_components/BookingPanel.tsx:136`
**Area:** `app` (owner booking page)
**Criterion:** Accessibility
**Impact:** Tiny: one attribute

The alert has `id="booking-error"`, and focus moves to it, but the fieldset's `aria-describedby` only names `booking-hint`. After focus leaves the alert, a screen reader user returning to the checkboxes isn't told why the submit failed. Set `aria-describedby={failureAlert ? "booking-hint booking-error" : "booking-hint"}`.

### [ADVISORY] Timetable > "Full" button: disabled state rests on `aria-disabled` alone

**File:** `app/timetable/_components/SessionCard.tsx:39`
**Area:** `app` (timetable)
**Criterion:** Accessibility
**Impact:** Tiny: check the Button component

"Full" is a focusable button with `aria-disabled` and no visible click guard. It sits outside a form, so nothing submits. Confirm that `Button` ignores clicks when `aria-disabled` is set, and that its disabled styling meets contrast. The sr-only text reads "Full: <class>", which is good.

### [ADVISORY] My bookings > Cancel failure: the error doesn't say which booking

**File:** `app/account/_components/UpcomingBookings.tsx:40`
**Area:** `app` (My bookings)
**Criterion:** UX
**Impact:** Small: one file

When a cancel fails, the alert reads "We could not cancel your booking." at the top of the table. With several rows the owner can't tell which one failed. The row's button returns to normal, so a retry works. Consider naming the class and time in the alert, using the row's `context`.

## Journeys walked

- Owner books dogs into an open session (timetable, Book, tick dogs, Confirm, flash on My bookings): completes. The live hint, the too-many warning, the disabled already-booked dogs and the Doga "You join in." alert are all present.
- Owner hits a full or started session, or has no dogs: completes. The full state offers alternatives, started offers View timetable, and no-dogs offers Add a dog.
- Owner cancels a booking: completes. The confirm dialog opens, the flash shows "Booking cancelled.", and the already-cancelled and started cases return a flash.
- Owner's My bookings empty state, past table and load error (`app/account/error.tsx`): completes.
- Signed-out visitor, Book to /sign-in to new demo to the same session: completes. `DemoCredentials` shows "Continue where you left off", and `/book?slot&at` resolves to the visitor's own session or a started or 404 state.
- Admin opens a booking page or My bookings: completes. The owner-page gate shows the notice, and `/book` is deliberately left out of `requiredRole`.
- Phone (375px): tables stack through `DataCell` labels, the dog checklist is one column below `sm`, and tap targets are large. No problem found in the code.

## Working well

- The selection survives a refusal both with JavaScript (state plus `defaultChecked`) and without it (the payload echoes the ids), and the Confirm button is pending-disabled against double submits.
- The flash is a one-shot cookie that the client clears, announced through the layout's live region, so a refresh doesn't repeat it.
