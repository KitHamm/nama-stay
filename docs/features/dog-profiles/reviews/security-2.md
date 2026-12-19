Reviewer: security
Reviewed commit: e51410cfe33403447395a1d9eea1491df569672c
Scope: re-review since 67b96aa006010466b900b4c0b0b143ee2a833dcd
Blocking: 0
Advisory: 0

# Security review: Dog profiles, round 2

## Summary

This round only answers Kit's round 1 requests, and every change runs on the client. I checked the new
unsaved-changes guard (`lib/site/unsaved-changes.ts` and its use in `app/dogs/_components/DogForm.tsx`), the
`LiveStatus` cleanup (`components/LiveStatus.tsx`), the fixed "Go to My dogs" link in `app/dogs/error.tsx`, the
class-name changes in `DogAvatar.tsx`, `DogCard.tsx`, `AvatarPicker.tsx` and `DogCapNote.tsx`, and the test changes.
No Server Action, DAL read, route or auth path changed, so the ownership and `demoSessionId` scoping I checked in
round 1 still holds. I found nothing blocking.

## Previous findings

Round 1 had no blocking findings.

## Findings

No findings.

## Working well

- The guard only reads the clicked anchor's `href` to compare origin and path, and it never navigates by itself. It can
  only stop a navigation or let it through, so it adds no open-redirect or script-injection path. Dog notes are still
  shown as escaped React text in `DogCard.tsx`.
- `app/dogs/error.tsx` still shows and logs nothing about the error. The new link is a fixed internal path.
