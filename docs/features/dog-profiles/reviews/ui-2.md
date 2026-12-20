Reviewer: ui
Reviewed commit: e51410cfe33403447395a1d9eea1491df569672c
Scope: re-review since 67b96aa006010466b900b4c0b0b143ee2a833dcd
Blocking: 0
Advisory: 0

# UI design review: dog-profiles, round 2

## Summary

I reviewed the changes since round 1: the avatar hover state, the capped cap note, the error boundary link, the unsaved-changes guard and the live status reset. No new UI issues. The round 1 advisory on the avatar picker hover and the one on the cap note width are both done.

## Previous findings

Round 1 had no blocking findings.

## Resolved advisories

- The avatar picker has no hover state
- Cap note is an info banner standing in for the header button

## Findings

No findings.

## Working well

- `AvatarPicker.tsx` adds the hover border to unchecked options only (`not-has-checked:hover:border-border-strong`), so the checked border is not overridden.
- The error boundary's "Go to My dogs" link uses the global anchor style, like the same link in `DogForm.tsx`, and wraps next to the button on narrow screens.
