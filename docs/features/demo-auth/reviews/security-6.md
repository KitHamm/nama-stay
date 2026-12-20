Reviewer: security
Reviewed commit: 5ad33960820e4b05d68d3e29b9e073fab5232d26
Scope: re-review since a1cf64033b58d30d93ca89d5a6ccb5689115d8bf
Blocking: 0
Advisory: 0

# Security review: demo-auth, round 6

## Summary

This round carries out Kit's requests 10 to 12, and every change is client-side.
`app/sign-in/_components/DemoCredentials.tsx` gains a `beforeunload` warning, a "Don't leave this page" note,
`select-all` on the values and a "Copy password" button. `app/sign-in/_components/SignInForm.tsx` now moves focus to
the password field after a generic failure and links the alert to it with `aria-describedby`. No Server Action, DAL
call, auth path or data shape changed. The password was already in the Client Component's props, and it is still shown
only once. I found nothing blocking.

## Previous findings

Round 5 had no blocking findings.

## Findings

No findings.

## Working well

- The copy button writes to the clipboard only when the visitor clicks it. The catch reports failure without logging
  or echoing the password, and the status text never contains the value.
- The generic sign-in failure still shows one message for an unknown email and a wrong password. The focus change
  doesn't make the two cases look different, so it doesn't open a way to find out which accounts exist.
