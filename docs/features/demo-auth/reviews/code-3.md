Reviewer: code
Reviewed commit: 32d7d52bf050ddd7e7b0057fab92198752d7744b
Scope: re-review since e199f9ab8db4f8f71b4ea1de7edf66b3f4955934
Blocking: 0
Advisory: 1

# Code quality review: demo-auth, round 3

## Summary

Reviewed the diff since round 2: `lib/auth/authorize.ts` and `lib/auth/login-throttle.ts` now run the sign-in throttle check, the password compare and the failure record in one transaction under per-email and per-IP advisory locks. Expired-demo logins with the right password no longer record a failure. I found no bugs. One advisory: the bcrypt compare runs while the transaction holds a pooled connection and the locks.

## Previous findings

Round 2 had no blocking findings.

## Findings

### [ADVISORY] bcrypt compare runs inside the locked transaction

**File:** `lib/auth/authorize.ts:L30`
**Area:** `lib/auth` (sign-in)
**Criterion:** Performance
**Impact:** Small: one file, needs a test

`bcrypt.compare` (about 100 ms or more) runs while the transaction holds a pooled connection and both advisory locks. Attempts for one email or IP are serialised for that time. That is the intended trade for an atomic throttle, but a burst of attempts across many emails can hold many pool connections at once. Interactive transactions also have Prisma's default 5 s timeout. If this shows up under load, run the compare after the lock and count check, then record in a short second step. Alternatively, set an explicit `timeout` and `maxWait` on the `$transaction` call.

## Against the description

- Login throttle (5 failures per email or IP in 15 minutes), enforced atomically: met. Parallel attempts are serialised, and the integration tests cover both the same-email and the same-IP case.
- Expired demo session cannot sign in, with a generic failure: met. It no longer consumes the throttle.
- Throttled attempt records nothing: met. The throw rolls the transaction back.
- All earlier requirements: unchanged and still met.

## Working well

- The lock order is fixed (email, then IP), and nothing waits on an email lock while holding an IP lock, so there is no deadlock cycle.
- `Db = Prisma.TransactionClient` with a `prisma` default keeps the other callers untouched. The parallel-attempt integration tests assert the exact count of 5 recorded failures, so they can fail.
