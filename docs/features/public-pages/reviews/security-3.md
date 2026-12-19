Reviewer: security
Reviewed commit: 434b10cf722b54f327bcfb27141ff77fad9e32f8
Scope: re-review since 91bb3dac4400de717199e8f5c3bae1ccf1ed4d30
Blocking: 0
Advisory: 0

# Security review: Public pages, round 3

## Summary

Since round 2 the code changes are in `components/SiteHeader.tsx`, `components/MobileMenu.tsx` and
`components/NavLinks.tsx`, plus their unit tests. `SiteHeader.tsx` moves the sign-in, role switch and sign-out markup
into a local `AccountActions` server component that the desktop row and the drawer both use. It still calls the same
`signOutAction` and `SwitchRoleButton` with `currentRole` only. The whole `user` object stays on the server and only
the display name and role reach the client, as before. `MobileMenu.tsx` adds a `matchMedia` listener that closes the
drawer above lg and cleans itself up on unmount. `NavLinks.tsx` only moves a class name. None of this adds an entry
point, data read, user input or URL.

## Previous findings

Round 2 had no blocking findings.

## Findings

No findings.

## Working well

- `AccountActions` is a server component defined in `SiteHeader.tsx`, so the signed-in user record is never passed as
  props to a Client Component. Only `user.role` reaches `SwitchRoleButton`, the same as before the refactor.
- The drawer still remounts on `user?.id`, so after a sign-out or role switch an open drawer can't keep showing the
  previous login's account actions.
