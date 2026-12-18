Reviewer: code
Reviewed commit: 87cef1b4184c742d1c6d3582e7966145d0f5d618
Scope: full review since feb6fcfb30fce95511d405e98158ee58cda31af3
Blocking: 0
Advisory: 3

# Code review: project-scaffold, round 1

## Summary

I reviewed the hand-written scaffold files: `auth.ts`, `auth.config.ts`, `proxy.ts`, `lib/dal/index.ts`, `lib/prisma.ts`, the Prisma schema, migration and seed, and the Vitest setup under `__tests__/`. I skimmed the lockfile and left it alone. I found no blocking problems. The DAL rejects a missing session before any Prisma call, and the test DB guards and per-worker clones are sound. The advisories are small: a loose path prefix match, an untested `authorize`, and a pointless mock.

## Findings

### [ADVISORY] Protected-path check matches by loose prefix

**File:** `auth.config.ts:L14`
**Area:** tooling (auth scaffold)
**Criterion:** Bug risk
**Impact:** Tiny: one line, no behaviour change for current routes

`path.startsWith("/account")` also matches `/accounting`, and `startsWith("/admin")` also matches `/administration`. Public pages with those prefixes would redirect to sign-in. Match the segment instead.

```ts
// before
const isProtected = path.startsWith("/account") || path.startsWith("/admin");
// after
const isProtected = /^\/(account|admin)(\/|$)/.test(path);
```

### [ADVISORY] No test for `authorize` in the credentials provider

**File:** `auth.ts:L16`
**Area:** tooling (auth scaffold)
**Criterion:** Tests
**Impact:** Medium: extract the function, add a unit test

`authorize` has real logic: input parsing, the unknown-email dummy-hash path, and the role in the returned user. It is inline in the provider config, so it can't be tested directly. Extract it to `lib/auth/authorize.ts` and cover wrong password, unknown email and bad input. The demo-auth feature will build on this, so it is cheap to do now.

### [ADVISORY] Unused `findUnique` mock in the DAL tests

**File:** `__tests__/unit/lib/dal/index.test.ts:L3`
**Area:** tooling (tests)
**Criterion:** Tests
**Impact:** Tiny: one file

The DAL never imports `prisma`, so `expect(findUnique).not.toHaveBeenCalled()` can never fail. It looks like it proves "before any Prisma call" but doesn't. The real check is that the DAL returns the error. Drop the assertion and the mock, or put the guarantee in a test that spies on a module the DAL actually uses.

## Against the description

- Scaffold, auth skeleton, test setup, docs and design committed on `dev` (10 commits): met.
- Branch `chore/project-scaffold` cut from local `dev`, so the PR carries those commits: met.
- No feature behaviour (no pages, sign-in or booking code): met. Only a placeholder home page exists.
- Exceptions (eslint, tsconfig, vitest configs, `package.json` scripts): present as described. No tests are deleted or skipped.

## Working well

- `__tests__/utils/env.mts` and `global-setup.ts` combine a test-database name and host guard, an advisory lock and per-worker template clones. This makes the destructive `resetDatabase` safe.
- `auth.config.ts` is split from `auth.ts`, so `proxy.ts` stays free of bcrypt and Prisma. `authorize` also compares against a dummy hash to keep timing even.
