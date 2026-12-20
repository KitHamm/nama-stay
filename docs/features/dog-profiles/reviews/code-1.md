Reviewer: code
Reviewed commit: 67b96aa006010466b900b4c0b0b143ee2a833dcd
Scope: full review since 8a122f7c4a9c8e9a0510454d8be70b360f01d02d
Blocking: 0
Advisory: 3

# Code review: dog-profiles, round 1

## Summary

I reviewed the Dog model and migration, the three actions in `app/actions/dogs.ts`, `lib/dal/dogs.ts`, the form schema, the flash cookie, the starter dogs in the demo transaction, the `/dogs` pages and the shared components (ConfirmDialog, DogAvatar, TextArea, LiveStatus). The code is tight. Ownership scope is inside every write, the cap check runs under an advisory lock in one transaction, and logs carry ids only. I found nothing blocking. The advisories are small.

## Findings

### [ADVISORY] A repeated flash message is not announced again

**File:** `app/dogs/_components/DogFlash.tsx:12`
**Area:** Next.js app (`app/dogs`)
**Criterion:** Accessibility
**Impact:** Small: one file

`LiveStatus` calls `setStatus(text)` in an effect. The live region sits in `app/dogs/layout.tsx`, which stays mounted. If an owner saves "Biscuit" twice in a row, the text is identical, React skips the state update and a screen reader hears nothing the second time. `key={flash}` on the page has the same limit, because the banner itself is not remounted either. A cheap fix is to clear the status on unmount in `LiveStatus` (set "" in the effect cleanup), so the next identical message is a change again.

### [ADVISORY] Class strings are concatenated by hand in DogAvatar and DogCard

**File:** `components/DogAvatar.tsx:54`
**Area:** Shared components
**Criterion:** Code smell
**Impact:** Tiny: two files, no behaviour change

`DogAvatar` builds `className` with a template string, which leaves a trailing space when `className` is undefined. `DogCard.tsx:19` picks between two text colours with a template string. The project has no `cn()` helper yet, so adding a small one (or using the two-line conditional pattern used elsewhere) would stop this repeating once class-booking reuses the avatar.

### [ADVISORY] migration_lock.toml was rewritten

**File:** `prisma/migrations/migration_lock.toml:1`
**Area:** Tooling
**Criterion:** Code smell
**Impact:** Tiny: revert two comment lines

The migration command added two header comment lines to the lock file. This is harmless, but it is unrelated noise in the diff. Revert it, or leave it if the Prisma version always writes it.

## Against the description

- My dogs list, Add, Edit and Remove with confirm dialog: met (`app/dogs/*`, `ConfirmDialog`).
- "My dogs" nav link after Timetable: met (`lib/site/navigation.ts`).
- Two starter dogs per new demo, in the demo transaction: met (`createStarterDogs`, `lib/demo/create-demo-session.ts`).
- Dog model shaped for regulars (`ownerUserId` optional, `ownerName`): met.
- Admin and signed-out behaviour as /account: met (`requiredRole` covers `/dogs`, pages and layout gate with `requireOwnerPage`).
- Field rules and messages (trim, name, breed, age digits-only 0 to 30, notes, avatar 0 to 7): met (`lib/dogs/dog-form.ts`).
- Cap of 10, checked in the insert transaction with an advisory lock; the note replaces the button and shows on /dogs/new: met.
- Remove: hard delete now, soft-delete left to class-booking, already-removed treated as gone: met (`removedAt: null` in the `where`).
- Gone, expired and generic failure messages with values kept: met (controlled inputs, `code` handling in `DogForm`).
- 404 for removed, missing or another owner's dog: met (`findOwnerDog` scoped).
- Flashes via cookie plus the live region: met.
- Errors logged without names, breeds or notes: met.
- Tests (unit, integration, a11y): present. Changes to existing tests (nav, SiteHeader, landing, template, auth.config) match the plan.

## Working well

- Ownership and session scoping sit in the write itself (`update` and `delete` with `demoSessionId`, `ownerUserId`, `removedAt: null` in `where`, P2025 mapped to "no longer on your account"), so a dog id can't be probed.
- The cap check uses a transaction-scoped advisory lock with a parameterised tagged `$executeRaw`, which makes the "two quick saves end with 10" requirement true.
