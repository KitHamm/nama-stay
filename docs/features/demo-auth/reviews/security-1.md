Reviewer: security
Reviewed commit: 51094a2d666a70490a13af853b6051393e709f87
Scope: full review since 99ae31fc458d71bbd4527acc27853859830390f1
Blocking: 0
Advisory: 3

# Security review: demo-auth, round 1

## Summary

I traced every entry point in the diff: `app/actions/auth.ts` (sign-in, demo creation, role switch, sign-out), the
Auth.js callbacks at `/api/auth/callback/credentials` and `/api/auth/callback/demo-switch`, the `/sign-in`, `/account`
and `/admin` pages and layouts, and `proxy.ts` through `lib/dal`, `lib/auth/*`, `lib/demo/create-demo-session.ts` and
Prisma. I found no way to reach another visitor's demo session or to bypass the throttle. Brute-forcing a password is
not practical either. The throttle lives in `authorize`, Auth.js enforces CSRF on both Credentials callbacks, and the
switch target comes from the signed cookie plus the database. `safeNextPath` covers the open-redirect tricks, and nginx
overwrites `X-Real-IP`. All three findings are advisory. The main one: `createDemoSession` runs a cost-12 bcrypt hash
before the per-IP limit check, so a refused creation still costs that CPU.

## Findings

### [ADVISORY] Demo creation hashes the password before checking the rate limit

**File:** `lib/demo/create-demo-session.ts:L31`
**Area:** auth (demo creation, public Server Action)
**Criterion:** Security
**Impact:** Small: one file, reorder plus an existing test still passes

`createDemoSession` runs `bcrypt.hash(password, 12)` (about 250 ms of CPU) on every call, before the transaction
checks the hourly per-IP limit and the 200 cap. `createDemoAccount` is public. Once an IP hits the limit, each further
call is refused but still costs a full hash, and then the advisory lock. An anonymous visitor who keeps posting the
action can tie up the droplet's CPU with no limit holding them back. The login throttle does not have this problem
because it refuses before `bcrypt.compare`. Run a cheap pre-check without the lock before hashing, and keep the locked
re-check for correctness:

```ts
// before
const passwordHash = await bcrypt.hash(password, BCRYPT_COST);
return prisma.$transaction(async (tx) => { /* lock, checks, create */ });

// after
const hourAgo = new Date(now.getTime() - HOUR_MS);
const [recentCount, live] = await Promise.all([
	prisma.demoSession.count({ where: { ipHash, createdAt: { gt: hourAgo } } }),
	prisma.demoSession.count({ where: { expiresAt: { gt: now } } }),
]);
if (recentCount >= MAX_DEMO_SESSIONS_PER_IP_PER_HOUR || live >= MAX_LIVE_DEMO_SESSIONS) {
	// fall through to the locked transaction only to compute the same refusal (or compute retryInMinutes here)
}
const passwordHash = await bcrypt.hash(password, BCRYPT_COST);
return prisma.$transaction(async (tx) => { /* unchanged: lock, re-check, create */ });
```

A `limit_req` zone on the sign-in path in the nginx vhost would also cap this, but that file is kit-managed.

### [ADVISORY] Per-IP limits count each IPv6 address separately

**File:** `lib/auth/client-ip.ts:L7`
**Area:** auth (client IP, creation limit and login throttle)
**Criterion:** Security
**Impact:** Small: one function plus unit tests

The nginx vhost listens on `[::]:80`, so visitors can arrive over IPv6. `getClientIp` returns the full address and
`hashIp` hashes it as is. One person with an ordinary home or VPS IPv6 /64 controls 2^64 addresses. By rotating through
40 of them at 5 creations each, they can fill the 200-live cap in minutes, and every other visitor then sees "The
studio is fully booked" for 24 hours. The same rotation also gets around the per-IP login throttle. The per-email
throttle still holds, and 96-bit passwords make guessing hopeless, so the real risk is denial of the demo, not account
takeover. Bucket IPv6 addresses by their /64 prefix before hashing:

```ts
export function hashIp(ip: string): string {
	// One IPv6 /64 is usually one customer, so count it as one visitor.
	const key = ip.includes(":") ? ipv6Prefix64(ip) : ip;
	return createHmac("sha256", secret).update(`ip:${key}`).digest("hex");
}
```

`ipv6Prefix64` must expand `::` before taking the first four groups.

### [ADVISORY] Login throttle check and record are not atomic

**File:** `lib/auth/login-throttle.ts:L13`
**Area:** auth (login throttle)
**Criterion:** Security
**Impact:** Medium: touches the throttle and authorize, needs a concurrency test

`authorize` counts failures, then runs bcrypt (about 250 ms), then records the failure. Many requests sent in parallel
all pass the count before any of them records, so one burst can get far more than 5 guesses past the throttle. This
does not matter now: the generated passwords are 96 bits of randomness. It will matter if a later feature lets users
choose their own passwords. The fix is to record the attempt before comparing, then delete or ignore it on success, or
to serialise per email and IP with `pg_advisory_xact_lock(hashtext(email))`, as demo creation already does.

## Working well

- `authorizeSwitch` gets the caller's identity from the signed session cookie (`getToken`) and the target from the
  database, never from the request body. Auth.js also requires a verified CSRF token on Credentials callbacks. A
  direct POST to `/api/auth/callback/demo-switch` can therefore only reach the caller's own other login.
- The throttle is enforced in `authorize`, not only in the action. Unknown emails still run a bcrypt compare against
  the dummy hash, and an expired demo session gets the same generic failure as a wrong password. That closes the
  bypass described in standards §6 and gives no hint about which accounts exist.
