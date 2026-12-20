Reviewer: ui
Reviewed commit: a80c1c9ff26dbb1c87ec5dd8589bc82eac2b5cdc
Scope: re-review since 51ecfbfc30e65a19ddfee7cc8729a7229d3e1815
Blocking: 1
Advisory: 2

# UI design review: admin timetable, round 2

## Summary

Re-reviewed the round 2 changes against the six round 1 advisories: the new kit `Checkbox` (`components/ui/Checkbox.tsx`) in `ClassTypeForm.tsx`, slot Remove moved into `SlotForm.tsx`, the merged submit buttons, the removal copy, the `Full` badge in `AdminSessionLink.tsx`, and the route-aware heading in `app/admin/error.tsx`. Most now follow the design and the kit. One regression is blocking: the new hover on the Present and Absent buttons in `AttendanceToggle.tsx` also applies to disabled buttons, so a session that has not started shows a brightened, apparently clickable control.

## Previous findings

No blocking findings in round 1.

## Resolved advisories

- Owner-attends checkbox is a native control, not the design's checkbox
- Slot Remove sits in the table row, not in the slot dialog as the design shows
- Present and Absent buttons have no hover state
- Removal flash copy differs from the design
- Save and Add buttons are duplicated in both form components

## Findings

### [BLOCKING] Disabled Present and Absent buttons light up on hover

**File:** `app/admin/sessions/[id]/_components/AttendanceToggle.tsx:11`
**Reason:** Standards §9 (a disabled control gets dimmed styling, and `cursor-not-allowed`), and the kit's own rule in `components/ui/button-classes.ts`, where `BASE` cancels hover on disabled controls with `aria-disabled:hover:bg-surface-sunken`.

The `BUTTON` class adds `not-aria-pressed:hover:bg-brand-soft`. That matches every unpressed button, including one with the native `disabled` attribute, which the page sets before the session starts. The hover rule has higher specificity than `disabled:bg-surface-sunken`, so a disabled, unpressed Present or Absent button turns `brand-soft` on hover. The control then looks clickable while it does nothing, and the page's hint is the only sign it is disabled. Enabled buttons are unaffected.

**Suggested fix:**

```tsx
// before
const BUTTON = "min-h-11 min-w-11 cursor-pointer bg-surface-raised px-3.5 text-sm font-semibold text-ink not-aria-pressed:hover:bg-brand-soft focus-visible:-outline-offset-3 disabled:cursor-not-allowed disabled:bg-surface-sunken disabled:text-ink-muted";
// after: the hover only applies while the button is enabled, so a disabled one keeps the sunken fill
const BUTTON = "min-h-11 min-w-11 cursor-pointer bg-surface-raised px-3.5 text-sm font-semibold text-ink not-aria-pressed:enabled:hover:bg-brand-soft focus-visible:-outline-offset-3 disabled:cursor-not-allowed disabled:bg-surface-sunken disabled:text-ink-muted";
```

### [ADVISORY] Before-start hint for the slot form is plain text above the buttons

**File:** `app/admin/classes/_components/SlotForm.tsx:146`
**Area:** `apps/web` (studio admin, Classes and schedule dialogs)
**Criterion:** UI consistency
**Impact:** Tiny: one line, no behaviour change

The new "Add a class type first." line is `<p className="text-sm font-medium text-ink-muted">`. The kit's hint text is `text-sm text-ink-muted` with no `font-medium` (`components/ui/Field.tsx`, the hint span), and the admin's other notes (`app/admin/_components/AdminHeader.tsx`, the session page's attendance hint) use the same plain muted style. The weight makes this one line read as a label in the dialog. Drop `font-medium`, or use the same class as the attendance hint so it reads as a hint and not a label. Its submit button is correctly disabled in the same change.

**Suggested fix:**

```tsx
// before
{noClassTypes ? <p className="text-sm font-medium text-ink-muted">{SLOT_NO_CLASS_TYPE_MESSAGE}</p> : null}
// after
{noClassTypes ? <p className="text-sm text-ink-muted">{SLOT_NO_CLASS_TYPE_MESSAGE}</p> : null}
```

### [ADVISORY] Session page errors are headed "Timetable"

**File:** `app/admin/error.tsx:12`
**Area:** `apps/web` (studio admin, error state)
**Criterion:** UI consistency
**Impact:** Tiny: one line in one file

`headingFor` returns "Timetable" for `/admin/sessions/...`. The session page's own header is the class name (`app/admin/sessions/[id]/page.tsx`, the `AdminHeader title={session.className}`), so a failed session page is headed with a page name it does not show. Reached from the timetable, "Timetable" is defensible, since the session is part of that section. Decide which one the admin should see. If it is the class name, the boundary would need the session's name, which the error boundary can't read, so the simpler choice is to keep "Timetable" and say so in the plan.

**Suggested fix:**

```tsx
// Keep as it is and record the decision, or name the section for every session path:
if (pathname === ADMIN_PATH || pathname?.startsWith(`${ADMIN_PATH}/sessions/`)) return "Timetable";
```

## Working well

- `components/ui/Checkbox.tsx` draws the design's `.check` with kit tokens (`border-border-strong`, `bg-brand`, `text-brand-contrast`), a visible focus ring and disabled styling, and keeps the native input in the tree. The label is `text-sm font-semibold text-ink`, the same as the form's other labels.
- `RemoveSlotButton` now sits right-aligned in the slot dialog's action row with `ms-auto`, using the kit's `danger-quiet` variant and the `ConfirmDialog` pattern, so the design's placement and the rest of the admin's confirmations line up.
