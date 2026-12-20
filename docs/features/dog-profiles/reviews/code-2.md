Reviewer: code
Reviewed commit: e51410cfe33403447395a1d9eea1491df569672c
Scope: re-review since 67b96aa006010466b900b4c0b0b143ee2a833dcd
Blocking: 0
Advisory: 1

# Code review: dog-profiles, round 2

## Summary

Re-reviewed the round 1 feedback work: the unsaved-changes guard (`lib/site/unsaved-changes.ts`, `DogForm.tsx`), the `LiveStatus` unmount clear, the error boundary link, the cap-note width, the avatar hover state and the class-string tidy-ups. Each ticked request is met or has a reasoned "no change" in the log. Round 1 had no blocking findings, and I found no new blocking issue in the new code.

## Previous findings

No blocking findings in round 1.

## Findings

### [ADVISORY] Unrelated formatting changes to existing tests

**File:** `__tests__/unit/components/SiteFooter.test.tsx:58`
**Area:** tests
**Criterion:** Tests
**Impact:** Tiny: revert two hunks, or leave them

The diff reflows the `hoisted` block in `__tests__/unit/lib/auth/authorize.test.ts` and one assertion in `SiteFooter.test.tsx`. Both are formatting only, with no change to behaviour or assertions, so I'm not treating them as the blocking "changed an existing test" case. Neither the plan nor the feedback asked for them. It's noise from running Prettier over files the feature doesn't otherwise touch.

## Against the description

- Feedback 1 and 4 (repeated flash announced again): met. `LiveStatus` clears the region in an unmount-only effect, with a test.
- Feedback 2 (class strings): met. `DogAvatar` adds `className` only when given, and `DogCard` picks the colour in a variable. No `cn()` helper was added, which the request allowed.
- Feedback 3 (migration_lock.toml): met. Left as Prisma 7 writes it, and the log says why.
- Feedback 5 (unsaved-changes guard): met. `useUnsavedChangesGuard` covers `beforeunload` and same-site link clicks while the values differ from `initial`. Modified clicks, new-tab links, downloads and in-page hash links are skipped. The tests cover the guard.
- Feedback 6 (error boundary): met. The "Go to My dogs" link was added and the message kept.
- Feedback 7 (form page header): met by a logged decision. The design's form screen uses the narrow container and its own h1, so there is no code change.
- Feedback 8 (cap note width): met. `max-w-2xl`.
- Feedback 9 (avatar hover): met. `not-has-checked:hover:border-border-strong` leaves the checked border alone.

## Working well

- The guard splits the click-classification logic into the exported pure `isLeavingLinkClick`. It has a thorough unit test, and the doc comment says plainly what it can't cover (in-app back button, Server Action buttons).
- The `LiveStatus` fix explains why it clears only on unmount (clearing on every change would batch with the new text). The comment prevents a regression.
