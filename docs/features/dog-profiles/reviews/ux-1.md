Reviewer: ux
Reviewed commit: 67b96aa006010466b900b4c0b0b143ee2a833dcd
Scope: full review since 8a122f7c4a9c8e9a0510454d8be70b360f01d02d
Blocking: 0
Advisory: 3

# UX review: dog-profiles, round 1

## Summary

I walked the owner journeys (list, add, edit, remove, empty, cap, failures) and the signed-out and admin gates through `app/dogs/*`, `app/actions/dogs.ts`, `DogForm`, `AvatarPicker`, `ConfirmDialog` and `DogFlash`. All the description's journeys complete. Typed values are kept on every failure, buttons show a busy state, the dialog is a native modal that turns into a sheet on a phone, and errors are tied to their fields. I found nothing blocking, only small polish items.

## Findings

### [ADVISORY] Flash > add or edit the same dog twice: second success message is not announced

**File:** `components/LiveStatus.tsx:L28`
**Area:** `components` (shared live region)
**Criterion:** Accessibility
**Impact:** Small: one file

`LiveStatus` sets the region's text in an effect keyed on `text`. Adding "Biscuit" twice in a row, or saving the same dog twice, gives the same string. The layout state doesn't change, so a screen reader is told nothing the second time. Clear the text on unmount (return a cleanup that calls `setStatus("")`), so each new flash is a real change.

### [ADVISORY] Dog form > Cancel or back with edits: no warning before discarding

**File:** `app/dogs/_components/DogForm.tsx:L120`
**Area:** `app/dogs`
**Criterion:** UX
**Impact:** Medium: needs a dirty check and a test

"Cancel", the breadcrumb and the nav links drop typed notes without asking. The form is short, so the risk is low, but notes can be long (500 characters). Consider a `beforeunload` guard while the values differ from `initial`.

### [ADVISORY] Edit page > load failure: error boundary says "your dogs" and offers no way back

**File:** `app/dogs/error.tsx:L11`
**Area:** `app/dogs`
**Criterion:** UX
**Impact:** Tiny: one link

The boundary also covers `/dogs/new` and `/dogs/[id]/edit`. A failed edit-page read shows the list's header and "We could not load your dogs.", which is wrong wording there. "Try again" is the only action. Add a "Go to My dogs" link, or keep the message generic.

## Journeys walked

- Owner > open My dogs from the nav: completes. "My dogs" sits after Timetable, and the cards show avatar, name, breed and age, notes and an Edit button whose label includes the dog's name.
- Owner > add a dog: completes. The first avatar is selected, the busy state shows, and the redirect shows the flash. Invalid input keeps the values and focuses the summary.
- Owner > edit a dog: completes. The form is prefilled, the title reads "Edit <name>", and Cancel returns to the list.
- Owner > remove a dog: completes. The dialog opens with focus on "Keep dog", Escape keeps the dog, and the flash follows. A failed removal shows the alert with a link back.
- Owner > empty state: completes.
- Owner > 10 dogs: completes. The note replaces the button on `/dogs` and on `/dogs/new`.
- Failures (list load, dog gone, expired demo, generic save failure): complete, with typed values kept.
- Signed-out visitor or admin > /dogs: completes. The gate reuses the `/account` pattern, and `requiredRole` covers `/dogs`.
- Phone 375px and keyboard: avatar grid is 4 columns on a phone with 44px targets, the dialog is a bottom sheet, and the radios have visible focus rings. Both work.

## Working well

- Server-side errors are plain language, tied to fields, and the form is controlled, so a failed save never loses input.
- `ConfirmDialog` uses a native `<dialog>`, puts focus on the safe choice first, and returns focus to the trigger.
