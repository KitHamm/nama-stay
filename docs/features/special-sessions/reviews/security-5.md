Reviewer: security
Reviewed commit: 75e2909e8587e6699e67d6f50b2c73b25c14424f
Scope: re-review since 21af13d5c428faf15bc806c9232ccf408413ec25
Blocking: 0
Advisory: 0

# Security review: Special sessions, round 5

## Summary

I reviewed the work for requests 15 to 19: the new `lib/site/form-without-reset.ts`, its use in `SpecialForm.tsx`, `SlotForm.tsx`,
`ClassTypeForm.tsx` and `DogForm.tsx`, and the restyled session page link. The dog form no longer has a native GET to fall back
to, so an early save can't put the dog's name and notes in the URL. I found no new way to read or change data. This was a read of
the code, the tests and the installed React source; I ran nothing.

## Previous findings

None: round 4 had no blocking findings.

## Resolved advisories

- The dog form puts its fields in the URL if submitted before the page is ready

## Findings

No findings.

## Working well

- With a function `action`, React's server HTML gives the form a placeholder `javascript:` action and an inline script that holds
  an early submit. `__tests__/a11y/early-save.spec.ts` checks that a refused early save leaves the URL unchanged and makes no
  navigation request.
- Pressing Save twice before the page is ready shouldn't add two dogs. The held saves run one after the other through
  `useActionState`, and the redirect after the first success cancels the rest. I read this in the React and Next.js source; no
  test covers it.
- The Server Actions are unchanged. `createDog` and `updateDog` still call `requireOwner()` first, validate every field on the
  server and take the owner and demo from the session, and the admin actions still start with `requireAdmin()`. The submitted
  values `DogForm` copies into its state only go back into the visitor's own fields, as escaped React values.
