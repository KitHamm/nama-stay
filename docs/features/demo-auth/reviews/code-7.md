Reviewer: code
Reviewed commit: cbf7c7c01753255c6b6db5573e62b9ea88bc1b3b
Scope: re-review since 5ad33960820e4b05d68d3e29b9e073fab5232d26
Blocking: 0
Advisory: 0

# Code review: demo-auth, round 7

## Summary

Reviewed the changes since round 6: the header status text stacking on small screens (`components/SiteHeader.tsx`, `SwitchRoleButton.tsx`), the shared `SignedInLead` component, the new `components/ui/Divider.tsx`, and the conditional `aria-describedby` spread in `SignInForm.tsx`, with its test. All are small, correct refactors with no behaviour regressions.

## Previous findings

Round 6 had no blocking findings.

## Resolved advisories

- Password field loses its field-error description

## Findings

No findings.

## Against the description

- Header shows the signed-in role with switch and sign-out controls: met, layout now stacks below `sm`.
- Account and admin pages show who is signed in: met, via the shared `SignedInLead`.
- Sign-in page divider between demo creation and email sign-in: met, now a UI kit component.
- Earlier description requirements: unchanged by this diff.

## Working well

- The `aria-describedby` fix spreads the prop only when needed, so `Field`'s computed description is no longer overridden, and a test covers it.
- Duplicated markup (the "Signed in as" lead and the divider) moved into single components without changing output.
