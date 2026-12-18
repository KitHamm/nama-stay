Tests written up to: dce488d6d0df1601f8365097c517c794eecf8ad9

## Covered
- Sign-in `authorize`: right login, generic null for unknown/wrong/expired, failure recording, bad input, throttle throw - `__tests__/unit/lib/auth/authorize.test.ts` (unit), `__tests__/integration/lib/auth/authorize.test.ts` (integration, real throttle: per email, per IP, 15-minute window)
- Cleanup delete failure (feedback #9): a rejecting loginAttempt.deleteMany still returns the user and logs an error - `__tests__/unit/lib/auth/authorize.test.ts` (unit)
- Sign-in atomicity (feedback #4, #5): lock then throttle check in one transaction (unit); 12 parallel wrong attempts per email and per IP let exactly 5 through (integration) - same two authorize test files
- Expired demo with the right password returns null and records no failure (feedback #6; replaces the earlier expectation of one recorded failure) - same two authorize test files
- Login and switch throttle counting, window and pruning - `__tests__/integration/lib/auth/login-throttle.test.ts` (integration)
- Client IP (X-Real-IP, last X-Forwarded-For, unknown) and `hashIp` - `__tests__/unit/lib/auth/client-ip.test.ts` (unit)
- `hashIp` IPv6 /64 bucketing, IPv4-mapped as IPv4, IPv4 and unreadable values unchanged - `__tests__/unit/lib/auth/client-ip.test.ts` (unit)
- No bcrypt hash when creation is refused (hourly limit, live cap) - `__tests__/integration/lib/demo/create-demo-session.test.ts` (integration)
- `createDemoAccount` returns a server error, creating nothing, when the throttle check fails - `__tests__/unit/app/actions/auth.test.ts` (unit)
- Landing: `roleHome`, `requiredRole`, `signInPath`, `safeNextPath` incl. open-redirect tricks - `__tests__/unit/lib/auth/landing.test.ts` (unit)
- Sign-in notices per search param - `__tests__/unit/lib/auth/sign-in-notice.test.ts` (unit)
- JWT and session callbacks incl. demo expiry - `__tests__/unit/auth.test.ts` (unit)
- Proxy `authorized` redirects, config - `__tests__/unit/auth.config.test.ts` (unit)
- DAL: missing/expired/wrong role, page redirects, `getSignedInUser` - `__tests__/unit/lib/dal/index.test.ts` (unit)
- `signInWithPassword`, `createDemoAccount`, `switchDemoRole`, `signOutAction` - `__tests__/unit/app/actions/auth.test.ts` (unit)
- Sign-in panel and form UI: create card, show-once credentials, limit/full messages, error summary and focus - `__tests__/unit/app/sign-in/_components/SignInPanel.test.tsx` (unit)
- Header per role - `__tests__/unit/components/SiteHeader.test.tsx` (unit)
- `createDemoSession`: 24h expiry, two logins, shared bcrypt hash, no plain password, hourly limit per IP, 200 cap, concurrency, cascade delete, one login per role - `__tests__/integration/lib/demo/create-demo-session.test.ts` (integration)
- `authorizeSwitch` with real encoded JWTs: own other login only, body ignored, forged/missing cookie, expiry, throttle by IP and demo session, SWITCH records - `__tests__/integration/lib/auth/authorize-switch.test.ts` (integration)
- Seed creates no users - `__tests__/unit/prisma/seed.test.ts` (unit, source check)
- Shared helpers updated: `__tests__/utils/db.ts` (`createUser`, `createDemoSession`, `createDemoPair`, `createLoginAttempt`)
- Credentials view: leave-page warning, note, copy button and statuses, select-all (feedback #10, #11) - `__tests__/unit/app/sign-in/_components/DemoCredentials.test.tsx` (unit)
- Generic sign-in failure focuses the password field, linked to the alert (feedback #12; the old "alert has focus" expectation was updated) - `__tests__/unit/app/sign-in/_components/SignInPanel.test.tsx` (unit)
- Password field keeps its field-error id in aria-describedby when there is no generic failure (feedback #17) - `__tests__/unit/app/sign-in/_components/SignInPanel.test.tsx` (unit)

## Not covered
- Full Auth.js endpoint POST (`/api/auth/callback/credentials`) and the real cookie flow - needs an e2e journey; `authorize` is proved directly instead (standards section 6)
- Pages `/account`, `/admin` rendering - thin server components over the DAL, left for e2e
- Seed absence of a user in a migrated database - checked on the seed source only

## Failing on purpose
- none

## Round 3 follow-up
- Sign-in transaction is short (feedback #7, #8): attempt recorded up front inside the transaction, bcrypt compare runs after it ends, a right password (also for an expired demo) deletes its own row, a wrong or unknown login keeps it - `__tests__/unit/lib/auth/authorize.test.ts` (unit), `__tests__/integration/lib/auth/authorize.test.ts` (integration, own row only; earlier failures kept)
- Unit tests that said a right login records no failure now check the row is deleted instead, as the up-front record deliberately changes that.
