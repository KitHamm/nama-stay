Reviewer: code
Reviewed commit: 5ad33960820e4b05d68d3e29b9e073fab5232d26
Scope: re-review since a1cf64033b58d30d93ca89d5a6ccb5689115d8bf
Blocking: 0
Advisory: 1

# Code review: demo-auth, round 6

## Summary

Reviewed the round 5 requests (feedback 10 to 12) in `DemoCredentials.tsx`, `SignInForm.tsx` and their tests. The beforeunload warning, copy button with polite status, select-all values and focus return to the password field all do what was asked. One small regression: passing `aria-describedby` to `Field` overrides its own described-by when the value is undefined.

## Previous findings

Round 5 had no blocking findings.

## Findings

### [ADVISORY] Password field loses its field-error description

**File:** `app/sign-in/_components/SignInForm.tsx:66`
**Area:** Sign-in form (`app/sign-in`)
**Criterion:** Accessibility
**Impact:** Tiny: one line, no behaviour change

`Field` computes `aria-describedby` from `hint` and `error`, then spreads `{...rest}` after it. Passing `aria-describedby={genericFailure ? "sign-in-error" : undefined}` puts the key in `rest` even when it is undefined, so it overrides the computed value. When the password has a field error (for example empty), the input no longer references `sign-in-password-error`. The ErrorSummary still announces the problem, so the harm is small.

**Suggested fix:**

```tsx
// before
aria-describedby={genericFailure ? "sign-in-error" : undefined}
// after
{...(genericFailure ? { "aria-describedby": "sign-in-error" } : {})}
```

## Against the description

- Feedback 10 (beforeunload prompt and "Don't leave this page" note, with tests): met.
- Feedback 11 (Copy password button with polite status on success and failure, select-all on the three values, with tests): met.
- Feedback 12 (focus returns to password after a generic failure, banner linked, alert kept, with test): met.
- Earlier description requirements: unchanged by this diff.

## Working well

- Clipboard failures are caught and given a distinct message, and the status region stays mounted so the announcement works.
- The focus effect separates field errors (summary) from a generic failure (password field) and keeps the alert banner.
