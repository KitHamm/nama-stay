Reviewer: ux
Reviewed commit: e51410cfe33403447395a1d9eea1491df569672c
Scope: re-review since 67b96aa006010466b900b4c0b0b143ee2a833dcd
Blocking: 0
Advisory: 0

# UX review: dog-profiles, round 2

## Summary

I re-reviewed the changes since round 1: the unsaved-changes guard (`lib/site/unsaved-changes.ts`, `DogForm.tsx`), the error boundary link (`app/dogs/error.tsx`) and the `LiveStatus` unmount reset. All three round 1 advisories are addressed, and I found no new problems. The guard only fires on plain same-site link clicks and `beforeunload`. A successful save or removal leaves through the action's redirect, so the user is never asked after a save.

## Previous findings

Round 1 had no blocking findings.

## Resolved advisories

- Flash > add or edit the same dog twice: second success message is not announced
- Dog form > Cancel or back with edits: no warning before discarding
- Edit page > load failure: error boundary says "your dogs" and offers no way back

## Findings

No findings.

## Journeys walked

- Owner > add a dog: completes. Leaving by Cancel, the breadcrumb or the nav asks first once the form differs from its initial values. Saving redirects with no prompt.
- Owner > edit a dog: completes. Same guard. Undoing the edits clears the dirty state, so no prompt.
- Owner > remove a dog: completes. The removal redirect is not a link click, so there is no prompt.
- Owner > failed read on `/dogs`, `/dogs/new` or the edit page: completes. The boundary offers "Try again" and a link to My dogs.
- Owner > repeated success flash: completes. The live region is cleared on unmount, so the same text is announced again.
- Phone and keyboard: unchanged since round 1. The avatar hover state is a pointer-only addition and focus rings are untouched.

## Working well

- The guard skips modified clicks, new-tab links, downloads and in-page anchors. The error summary's `#dog-name` links therefore don't trigger a false prompt.
- It sets `leaving` after the user agrees, so a full-page link load doesn't ask a second time. The code comments are honest that browser back and Server Action buttons are not covered.
