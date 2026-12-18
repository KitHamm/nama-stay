Reviewer: ui
Reviewed commit: 5ad33960820e4b05d68d3e29b9e073fab5232d26
Scope: re-review since a1cf64033b58d30d93ca89d5a6ccb5689115d8bf
Blocking: 0
Advisory: 0

# UI design review: demo-auth, round 6

## Summary

The diff since round 5 touches `app/sign-in/_components/DemoCredentials.tsx` (a "Copy password" button, a polite status line, a leave-page warning line, `select-all` on the credentials) and `app/sign-in/_components/SignInForm.tsx` (focus moves to the password field after a generic failure). Both use the shared kit: `Button` secondary/sm and `AlertBanner`. They follow the spacing and typography already on the page, and no hex values or inline styles were added. I found nothing blocking.

## Previous findings

Round 5 and earlier had no blocking findings.

## Findings

No findings.

## Working well

- The copy control reuses the kit `Button` (secondary, sm) with a `role="status"` region that stays mounted, so the confirmation is announced without layout shift. It sits in a `flex-wrap` row, so it holds at 375px.
- The generic sign-in failure keeps the kit `AlertBanner` (role alert) linked to the password field through `aria-describedby`. Focus returns to the cleared field, and the field-error path still focuses `ErrorSummary`.
