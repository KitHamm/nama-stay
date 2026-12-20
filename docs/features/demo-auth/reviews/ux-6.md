Reviewer: ux
Reviewed commit: 5ad33960820e4b05d68d3e29b9e073fab5232d26
Scope: re-review since a1cf64033b58d30d93ca89d5a6ccb5689115d8bf
Blocking: 0
Advisory: 0

# UX review: demo-auth, round 6

## Summary

The diff changes `app/sign-in/_components/DemoCredentials.tsx` and `SignInForm.tsx`. It adds a beforeunload warning, a Copy password button with a polite status message, and select-all on the credentials. After a generic sign-in failure, focus now returns to the cleared password field. The error alert is linked to that field with `aria-describedby`. These changes address three earlier advisories. I found no new problems.

## Previous findings

No blocking findings in the previous review.

## Resolved advisories

- Create demo > show-once credentials: no copy control, and the password is not marked as selectable text
- Sign in > failed attempt: a generic error does not return the cursor to the password field

## Findings

No findings.

## Journeys walked

- Create demo account, then see the credentials: completes. The warning, copy button and status are all present. A copy failure gives a clear fallback message.
- Sign in with a wrong password: completes. Focus returns to the password field and the error is announced and described.
- Sign in with empty fields: completes. The error summary takes focus.
- Role switch and "Continue to my account": unchanged and complete.

## Working well

- The copy status region stays mounted, so screen readers announce it politely. The failure message tells the visitor what to do next.
- The focus logic separates field errors, which focus the summary, from a generic failure, which focuses the password field. Neither case needs an extra Tab press.
