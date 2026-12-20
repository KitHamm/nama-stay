Reviewer: ui
Reviewed commit: 4491a495180e4b3a9aaf445245efd5486dbd76f4
Scope: full review since 0aaddd1ce6b46da2053a96f0ea40a72641899d6f
Blocking: 0
Advisory: 3

# UI design review: class booking, round 1

## Summary

I reviewed the Book a session page (`app/book`), My bookings (`app/account`), the timetable Book and Full buttons (`app/timetable/_components/SessionCard.tsx`) and the shared UI changes (`DataTable`, `ConfirmDialog`, `button-classes`, `globals.css`) against the design file's book and account screens and the `tokens.md` notes. The built screens keep the design's layout, hierarchy, copy and states, and they reuse the kit (Card-style surfaces, Button, ButtonLink, AlertBanner, EmptyState, Badge, DataTable, ConfirmDialog). The points that remain are small: one legend that does not match its sibling in the dog forms, two hand-rolled surfaces where the kit's Card fits, and a timetable button that shrinks at xl without being in the design.

## Findings

### [ADVISORY] Dog checklist legend is larger than the other form legends

**File:** `app/book/_components/BookingPanel.tsx:L173`
**Area:** `app` (Next.js app: booking page)
**Criterion:** UI consistency
**Impact:** Tiny: one class list, no behaviour change

The legend "Which dogs are coming?" uses `mb-3 font-semibold`, so it takes the body size. The other legend in the dog forms (`app/dogs/_components/AvatarPicker.tsx`, line 12) and the kit's `Field` label (`components/ui/Field.tsx`, line 18) use `text-sm font-semibold text-ink`, and the design's `.label` role is the same (`text-sm`, weight 600). Match the sibling: `<legend className="mb-3 text-sm font-semibold text-ink">`.

### [ADVISORY] Two hand-rolled surfaces where the kit's Card fits

**File:** `app/book/_components/BookingSummary.tsx:L12` and `app/book/_components/BookingPanel.tsx:L121` (the Full state's "Other sessions" panel)
**Area:** `app` (Next.js app: booking page), `components/ui` (Card)
**Criterion:** Reuse, UI consistency
**Impact:** Small: one line in `components/ui/Card.tsx` and two call sites

The summary card copies Card's surface classes into a `<section>` (the comment says so), because `Card` only renders `div` or `article`. The Full state's alternatives panel is a second hand-written surface (`rounded-lg border border-border bg-surface-sunken p-5`). The design shows that panel as a flat raised card (`card card--flat`), so the sunken background is also a small departure that the design's "Differs" list does not mention. Suggested fix: add `"section"` to the `as` union in `components/ui/Card.tsx`, render `<Card as="section" aria-labelledby="booking-summary">` in `BookingSummary.tsx`, and render the alternatives as `<Card as="div" className="mt-5">` (drop `bg-surface-sunken` to match the design's raised flat card, or keep it and add the change to the feature's "Differs" list if it was intended).

### [ADVISORY] Timetable Book and Full buttons shrink at xl

**File:** `app/timetable/_components/SessionCard.tsx:L39` and `:L43`
**Area:** `app` (Next.js app: timetable)
**Criterion:** UI consistency
**Impact:** Small: a layout check at 1280px, then one class change if needed

Both buttons add `xl:px-2 xl:text-xs`, so at the xl breakpoint they drop to 12px text and narrower padding, while every other `size="sm"` button in the app keeps the kit's `text-sm` and `px-4`. The design's timetable card uses a plain `btn btn--sm` with no xl override, and the "Differs from the design" list does not mention this. If the override is needed to fit the seven-day grid, say so in the feature's notes; otherwise prefer letting the badge row wrap, or widening the column, over shrinking the control. Check the Book button's label at 1280px next to the spots badge before deciding.

## Working well

- The My bookings table uses the new shared `DataTable` with `DataRow` and `DataCell`, and the mobile card stacking follows the design's table breakpoint (`max-md`, 48rem) and its caption and header styles. The Cancel column reuses `ConfirmDialog` with the kit's `danger-quiet` variant and screen-reader context.
- `BookPageFrame` mirrors the dog form frame (`app/dogs/_components/DogFormPage.tsx`: back link, `text-3xl sm:text-4xl` h1, narrow container). The Book page and the dog forms read as one family.
