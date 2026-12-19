Reviewer: ui
Reviewed commit: 67b96aa006010466b900b4c0b0b143ee2a833dcd
Scope: full review since 8a122f7c4a9c8e9a0510454d8be70b360f01d02d
Blocking: 0
Advisory: 3

# UI design review: dog-profiles, round 1

## Summary

I reviewed the My dogs list, the add and edit form pages, the avatar picker, the confirm dialog and the new kit pieces (`TextArea`, `ConfirmDialog`, the `danger` and `danger-quiet` button variants, `PageHeader` `action`). The feature is built from the existing kit (`PageHeader`, `Card`, `Field`, `ErrorSummary`, `EmptyState`, `AlertBanner`, `Button`) and uses theme tokens throughout. I found no blocking issues, only small consistency points.

## Findings

### [ADVISORY] Form pages skip the PageHeader the rest of the site uses

**File:** `app/dogs/_components/DogFormPage.tsx:7`
**Area:** `app/dogs` (owner pages)
**Criterion:** UI consistency
**Impact:** Small: one file

`DogFormPage` hand-writes an `h1` (`text-3xl sm:text-4xl`, `mb-8`) in a `max-w-xl` container, while the list page uses `PageHeader` (`pt-12 pb-8`, `max-w-6xl`). The form page therefore has a different top padding (`pt-10`) and a different left edge from the list page, so the title shifts when you go from list to form. If the design specifies this narrower layout, keep it. Otherwise reuse `PageHeader` (with the breadcrumb above it) and constrain only the form to `max-w-xl`.

### [ADVISORY] Cap note is an info banner standing in for the header button

**File:** `app/dogs/page.tsx:27`
**Area:** `app/dogs` (owner pages)
**Criterion:** UX
**Impact:** Tiny: check at 375px

At 10 dogs, `DogCapNote` renders a full-width `AlertBanner` in the `PageHeader` action slot, which is under the lead and has `mt-6`. A full-width banner there can look heavy next to the lead text. Check that it is capped to a readable width (for example `max-w-2xl`, like the lead) and that it holds at 375px.

### [ADVISORY] The avatar picker has no hover state

**File:** `app/dogs/_components/AvatarPicker.tsx:21`
**Area:** `app/dogs` (owner pages)
**Criterion:** UI consistency
**Impact:** Tiny: one class

The labels have `cursor-pointer`, checked and `has-focus-visible` styles, but no hover style. `Field` and the secondary button both change border on hover. Add `hover:border-border-strong` (unchecked only, so it does not override the checked border) so the radio options read as interactive.

## Working well

- The new kit parts follow the existing patterns. `TextArea` copies `Field`'s label, hint and error wiring and class set, and `ConfirmDialog` uses the kit `Button` with a bottom-sheet fallback below `sm`.
- The new button variants and `danger-hover` token are added to the theme and `button-classes.ts` rather than inlined. `TimetableStatus` now re-exports the shared `LiveStatus`, so the dog flash announcement reuses the timetable's live-region approach.
