Reviewer: ui
Reviewed commit: 51ecfbfc30e65a19ddfee7cc8729a7229d3e1815
Scope: full review since a54a821bb9d4645b2fc1565ffc4cfc0e0d00b9a2
Blocking: 0
Advisory: 6

# UI design review: admin timetable, round 1

## Summary

Reviewed the admin shell, the week view, the session page with attendance, the Classes and schedule page with its two tabs and dialogs, and the new UI kit pieces (`Dialog`, `Tabs`, `Select` error, `DataTable` caption, the `booked-meter` utility) against `docs/design/nama-stay/` (the admin Timetable, adminSession and adminClasses screens) and the kit. The built screens follow the design closely: the admin head, pill tabs, seg control, meter, sr-only captions and the table-to-card layout all match, and the "Differs from the design" items are the ones built. The findings that matter most are small: the owner-attends checkbox is a native control rather than the design's bordered checkbox, and the slot Remove action sits in the table row instead of in the slot dialog the design shows.

## Findings

### [ADVISORY] Owner-attends checkbox is a native control, not the design's checkbox

**File:** `app/admin/classes/_components/ClassTypeForm.tsx:156`
**Area:** `apps/web` (studio admin, Classes and schedule dialog)
**Criterion:** UI consistency
**Impact:** Small: one file

The checkbox is a bare `<input type="checkbox" className="size-5 cursor-pointer accent-brand">` inside a label with `font-medium`. The design's screen (`classForm`) uses a `.check` label: a 1.5px `border-strong` square with `radius .4rem`, a brand fill when checked and a brand-contrast tick, label text at the form's label weight. The rest of the form's labels are `font-semibold text-ink` (`Field`, `Select`), so the `font-medium` label is also off. No kit `Checkbox` exists; the only other checkbox (`app/book/_components/DogCheckbox.tsx`) is a card, not a field. Suggest a small `Checkbox` in `components/ui/` built to the design's `.check` look and used here, so the next checkbox doesn't have to copy the styling. In the meantime, at least align the label to `text-sm font-semibold text-ink` and give the box the design's border.

**Suggested fix:**

```tsx
// before
<label className="flex min-h-11 cursor-pointer items-center gap-3 font-medium">
	<input ... className="size-5 cursor-pointer accent-brand" />
// after (kit Checkbox, same markup as the design's .check)
<Checkbox id="class-owner-attends" name="ownerAttends" label="Owner attends (Doga style)" checked={...} onChange={...} />
```

### [ADVISORY] Slot Remove sits in the table row, not in the slot dialog as the design shows

**File:** `app/admin/classes/_components/SchedulePanel.tsx:44`
**Area:** `apps/web` (studio admin, Weekly schedule tab)
**Criterion:** UI consistency, Project standards (§11, the design is the reference for a screen's layout)
**Impact:** Medium: touches 2 files, needs the dialog to take a remove slot

The design's `slotForm` puts a Remove danger-quiet button in the dialog's `form-actions`, pushed to the right with `margin-left:auto`, and its table rows carry only Edit. The built rows carry Edit and Remove side by side, and the slot dialog (`SlotForm.tsx`) has no Remove. Description "Differs from the design" lists the class-type Remove and the confirmation, but not this move. Either follow the design (Remove in the dialog, via a `ConfirmDialog` opened from it) or add the placement change to the "Differs from the design" list so the screen is clearly intentional. The class-type table keeps Remove in the row, as the description says, so the two tables would then differ too; the same decision should cover both.

**Suggested fix:**

```tsx
// SchedulePanel.tsx, before: <RemoveSlotButton ... /> beside <SlotEditor slot={slot} ... />
// after, if the design placement is kept: SlotForm renders <RemoveSlotButton id={slot.id} label={...} /> in its
// form-actions with the Cancel button, pushed right (ms-auto), and the rows keep only Edit.
```

### [ADVISORY] Present and Absent buttons have no hover state

**File:** `app/admin/sessions/[id]/_components/AttendanceToggle.tsx:11`
**Area:** `apps/web` (studio admin, session page)
**Criterion:** States (standards §9: hover, focus-visible, active, disabled and loading on every interactive element, matching the kit)
**Impact:** Tiny: one line, no behaviour change

`BUTTON` sets `cursor-pointer`, `focus-visible` and `disabled:` styles, but nothing for `hover:`. The kit's `Button` variants all change on hover (`secondary` gets `hover:bg-brand-soft`, `quiet` too), and the design's `.seg` has no hover either, so this follows the design literally. A hover on the unpressed choice (for example `hover:bg-brand-soft`, applied as `not-aria-pressed:hover:bg-brand-soft`) would make the control read as clickable like the rest of the admin. Decide whether the design's no-hover is intended; if not, add the hover to `BUTTON`.

**Suggested fix:**

```tsx
// before
const BUTTON = "min-h-11 min-w-11 cursor-pointer bg-surface-raised px-3.5 text-sm font-semibold text-ink focus-visible:-outline-offset-3 disabled:cursor-not-allowed ...";
// after
const BUTTON = "min-h-11 min-w-11 cursor-pointer bg-surface-raised px-3.5 text-sm font-semibold text-ink not-aria-pressed:hover:bg-brand-soft focus-visible:-outline-offset-3 disabled:cursor-not-allowed ...";
```

### [ADVISORY] Admin error boundary heading does not match the page that failed

**File:** `app/admin/error.tsx:18`
**Area:** `apps/web` (studio admin, error state)
**Criterion:** UI consistency
**Impact:** Tiny: one line, no behaviour change

The boundary always renders `AdminHeader title="Studio admin"`, so a failed Timetable or Classes and schedule page shows a different heading from the page the admin was on. The inbox boundary it is modelled on repeats its own page title ("Inbox") in the same place, so the header should follow the route. Either use the route's title (the timetable and classes paths are known from `lib/admin/paths.ts`) or keep "Studio admin" and say so in the plan.

**Suggested fix:**

```tsx
// before
<AdminHeader title="Studio admin" />
// after: title from the path, falling back to the studio name
<AdminHeader title={onTimetable ? "Timetable" : "Studio admin"} />
```

### [ADVISORY] Removal flash copy differs from the design

**File:** `lib/admin/studio-rules.ts:88`
**Area:** `apps/web` (studio admin, flash notices)
**Criterion:** UX (the description's "Copy as in the design")
**Impact:** Tiny: one line in one file and its tests

The design's removal notice reads "Session removed from the schedule." The built message is "Removed from the schedule." (and "Removed from the schedule. N booked sessions kept." when some are kept). The shorter wording may be deliberate because it also covers the class type, but the description asks for the design's copy and the wording doesn't say what was removed on the Weekly schedule tab. Keep the generic form only if the description is updated.

**Suggested fix:**

```ts
// before
if (kept === 0) return "Removed from the schedule.";
// after
if (kept === 0) return "Session removed from the schedule.";
```

### [ADVISORY] Save and Add buttons are duplicated in both form components

**File:** `app/admin/classes/_components/ClassTypeForm.tsx:165`
**Area:** `apps/web` (studio admin, Classes and schedule dialogs)
**Criterion:** DRY, Code smell
**Impact:** Tiny: one block per form

`ClassTypeForm.tsx` (lines 165 to 174) and `SlotForm.tsx` (lines 142 to 151) each branch on `classType`/`slot` to render two identical `<Button type="submit" pending disabled>` elements, differing only in the label. Keep one button and compute the label: `{pending ? (isNew ? "Adding…" : "Saving…") : isNew ? "Add class type" : "Save"}`. Same markup, fewer places to drift.

**Suggested fix:**

```tsx
// before: a ternary that renders two identical <Button> elements
// after: one <Button type="submit" pending={pending} disabled={pending}>{label}</Button>
```

## Working well

- `AdminHeader` (`app/admin/_components/AdminHeader.tsx`) reproduces the design's `.admin-head` (sans, bold, `text-2xl`, with the actions and stats beside it) and the admin session page's stats `dl` keeps the design's value-above-label order.
- `Dialog` (`components/ui/Dialog.tsx`) reuses the `ConfirmDialog` class string and the sheet handle below `sm`, so the form dialogs and the confirmations look like one surface, as the plan asked.
- The session page's disabled attendance buttons keep the kit's dimmed and `cursor-not-allowed` styling and point at the visible hint through `aria-describedby`, so a future session explains itself.
