Reviewer: ux
Reviewed commit: cbf7c7c01753255c6b6db5573e62b9ea88bc1b3b
Scope: re-review since 5ad33960820e4b05d68d3e29b9e073fab5232d26
Blocking: 0
Advisory: 0

# UX review: demo-auth, round 7

## Summary

I reviewed the refactor and polish diff: `SignedInLead`, the `Divider` UI kit component, the `SiteHeader` layout change, the `SwitchRoleButton` alignment and the password `aria-describedby` fix in `SignInForm.tsx`. Nothing changes a journey. The header now stacks the status text above the buttons on phones, and the password field keeps its error description. There are no new blocking findings.

## Previous findings

Round 6 had no blocking findings.

## Resolved advisories

- Header > phone width: sign-out, role switch and status text wrap into up to three rows

## Findings

No findings.

## Journeys walked

- Create demo account, then show-once credentials, then land on the account page: completes. The shared `SignedInLead` renders the same text as before.
- Sign in with email and password: completes. Spreading `aria-describedby` only on a generic failure keeps the field's own error description when there is one.
- Role switch and sign out from the header: complete. At 375px the status text sits above the buttons, which wrap if needed, and the switch error text is left-aligned under its button.
- Admin landing page: completes.

## Working well

- `Divider` keeps the decorative rules `aria-hidden`, so a screen reader reads only the label.
- The header's mobile layout is explained in a comment, and the sm-and-up layout is unchanged.
