Reviewer: code
Reviewed commit: 348548b704f5a999f9b08cb2774706ff56105865
Scope: re-review since 32d7d52bf050ddd7e7b0057fab92198752d7744b
Blocking: 0
Advisory: 1

# Code quality review: demo-auth, round 4

## Summary

Reviewed the diff since round 3: `lib/auth/authorize.ts` and `lib/auth/login-throttle.ts` now take the locks, check the throttle and insert the attempt row in a short transaction. bcrypt runs after the transaction ends, and a right password deletes its own row by id (feedback #7 and #8). I found no bugs. The unit and integration test changes follow the feedback and can fail. One advisory on the cleanup delete.

## Previous findings

Round 3 had no blocking findings. Its one advisory (bcrypt compare inside the locked transaction) is fixed by this diff.

## Resolved advisories

- bcrypt compare runs inside the locked transaction

## Findings

### [ADVISORY] Cleanup delete after a right password is unguarded

**File:** `lib/auth/authorize.ts:L55`
**Area:** `lib/auth` (sign-in)
**Criterion:** Bug risk
**Impact:** Tiny: one try/catch or accept as is

If `prisma.loginAttempt.deleteMany` throws (a DB blip) after a correct password, `authorize` throws and the visitor sees the server error. The pre-recorded failure row also stays and counts against them. The window is small and the next attempt works, so this is not blocking. Wrapping the delete so a failure is swallowed or logged would let the sign-in succeed. Leaving the stray row is the lesser harm.

## Against the description

- Login throttle (5 failures per email or IP in 15 minutes), enforced atomically: met. The lock, count and insert are serialised per email and IP, so parallel attempts count each other before they compare. The integration tests assert exact counts.
- Expired demo session cannot sign in, with a generic failure and no throttle use: met. The row is deleted before the expiry check.
- Throttled attempt records nothing: met. The throw rolls the transaction back.
- Feedback #7 and #8 (short transaction, bcrypt outside it, delete own row on success, test): met.
- All earlier requirements: unchanged and still met.

## Working well

- `record` returns the row id, so success deletes only its own row. The new integration test checks that earlier failures survive six right-password sign-ins.
- A unit test asserts that bcrypt runs after the transaction has completed, which pins the new design.
