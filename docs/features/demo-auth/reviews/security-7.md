Reviewer: security
Reviewed commit: cbf7c7c01753255c6b6db5573e62b9ea88bc1b3b
Scope: re-review since 5ad33960820e4b05d68d3e29b9e073fab5232d26
Blocking: 0
Advisory: 0

# Security review: demo-auth, round 7

## Summary

This round carries out Kit's requests 13 to 17. Every change is presentational. `components/SiteHeader.tsx` and
`components/SwitchRoleButton.tsx` change layout classes only. `components/SignedInLead.tsx` and
`components/ui/Divider.tsx` pull out markup that was repeated. `app/sign-in/_components/SignInForm.tsx` sets
`aria-describedby` only when there is a generic failure. No Server Action, DAL call, auth path, session field or data
shape changed. `app/account/page.tsx` and `app/admin/page.tsx` still call `requireOwnerPage` and `requireAdminPage`
before they render, and they show the same session name and email as before, now rendered as React text children, so
they are escaped. I found nothing blocking.

## Previous findings

Round 6 had no blocking findings.

## Findings

No findings.

## Working well

- `SignedInLead` is a Server Component that gets only the name and email the pages already showed, so no extra session
  data reaches the page.
- The header still calls `signOutAction` and `switchDemoRole` through the same form actions. Moving them in the layout
  changed nothing about how they run on the server.
