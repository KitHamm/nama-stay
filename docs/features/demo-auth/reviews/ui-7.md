Reviewer: ui
Reviewed commit: cbf7c7c01753255c6b6db5573e62b9ea88bc1b3b
Scope: re-review since 5ad33960820e4b05d68d3e29b9e073fab5232d26
Blocking: 0
Advisory: 0

# UI design review: demo-auth, round 7

## Summary

The diff since round 6 moves the sign-in divider into the kit as `components/ui/Divider.tsx`. It adds `components/SignedInLead.tsx` for the account and admin page leads. It also restacks the signed-in status in `components/SiteHeader.tsx` on small screens. The classes are the same ones the inline divider used, with no hex values or inline styles. I found nothing blocking.

## Previous findings

Round 6 and earlier had no blocking findings.

## Findings

No findings.

## Working well

- `Divider` keeps the same tokens (`text-ink-muted`, `bg-border`) and the same spacing the inline version had, so `/sign-in` looks the same. The decorative rules stay `aria-hidden`.
- The `SiteHeader` change puts the status text above the buttons below `sm` and beside them from `sm` up. `SwitchRoleButton` is now `items-start`, so its error text lines up under the button instead of floating right.
