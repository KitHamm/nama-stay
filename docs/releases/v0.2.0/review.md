Reviewed commit: c0d8135f18b9f4c20920287b43f8b0c810f15467
Main base: 99ae31fc458d71bbd4527acc27853859830390f1
Scope: full

# Release review: dev into main

## Summary

v0.2.0 is the first real release. It takes `main` from the scaffold to the full MVP: demo-auth, studio-schema,
public-pages, class-timetable, dog-profiles, class-booking, demo-inbox, contact-form, admin-timetable and
demo-maintenance, plus five chores. That is 7 migrations and every Server Action, DAL module and page. Every entry point
is gated and scoped by `demoSessionId`, and the migrations are safe on the production database. The finding that matters
is in the deploy. Production sits behind Cloudflare (proxied) and the vhost does no `real_ip` translation. So the IP the
app reads (`X-Real-IP = $remote_addr`) is a Cloudflare edge address, and every per-IP limit (demo creation, sign-in
lockout, role switch, contact sends) is shared by everyone who reaches the site through that edge. Not safe to deploy
until that is fixed.

## Findings

### [BLOCKING] Per-IP limits key on the Cloudflare edge address, not the visitor

**File:** `lib/auth/client-ip.ts:L7`
**Reason:** Production traffic reaches nginx through Cloudflare's proxy: `deploy/demo-maintenance.md:L46` says "the
public hostname (through Cloudflare)", and the droplet runbook has the record proxied. The vhost
(`deploy/nginx-vhost.conf` `location /`, and the maintenance block in `deploy/demo-maintenance.md:L57`) sets
`X-Real-IP $remote_addr` with no `set_real_ip_from` / `real_ip_header`, and nothing in `docs/deployment.md` adds it.
The demo-maintenance security review notes the same thing ("the vhost has no `real_ip` trust"). So `$remote_addr` is
the Cloudflare edge IP, and `getClientIp` returns it for every visitor that edge serves. Cloudflare pools origin
connections, so a whole region's visitors share a handful of addresses. In production:
- `createDemoSession` (`lib/demo/create-demo-session.ts:L8`, `MAX_DEMO_SESSIONS_PER_IP_PER_HOUR = 5`): after five demos
  are created through one edge in an hour, every other visitor on that edge is told "You've created several demo
  accounts recently". The site's main journey stops working for most visitors once a few people have tried it.
- Sign-in lockout (`lib/auth/login-throttle.ts`, `MAX_FAILED_SIGN_INS = 5` per IP per 15 minutes): any one visitor, or a
  hostile one on purpose, who types five wrong passwords blocks sign-in for everyone on that edge. Because
  `createDemoAccount` (`app/actions/auth.ts`) also refuses creation when `isSignInThrottled(ipHash)`, it blocks demo
  creation for them too.
- The role switch (10 per IP) and contact sends (`claimContactSend`, 5 per IP) are shared the same way.

Each feature's gate tested the IP logic against a direct nginx connection. The failure only shows up once the code
runs behind the deployed Cloudflare proxy. Reading `CF-Connecting-IP` in the app is not a safe fix on its own: the
origin is not locked to Cloudflare's ranges (the runbook skips that on purpose), so a direct request could set it. The
fix belongs in nginx. Add `real_ip_header CF-Connecting-IP;` and one `set_real_ip_from <range>;` per published
Cloudflare IPv4 and IPv6 range (http or server level), so `$remote_addr`, and with it `X-Real-IP`, is the visitor
only when the connection really comes from Cloudflare. The maintenance block's `allow 127.0.0.1` still holds, because
Cloudflare overwrites any `CF-Connecting-IP` a client sends. Document it as a one-time set-up step in
`docs/deployment.md`, with a note to refresh the ranges, and correct the "IP as nginx saw it" wording in
`docs/engineering-conventions.md`.
**Fix:** `/fix "Per-IP limits see Cloudflare's edge IP: document nginx real_ip (set_real_ip_from Cloudflare ranges, real_ip_header CF-Connecting-IP) in docs/deployment.md"`

### [ADVISORY] Data model says the signed-out timetable is at full capacity

**File:** `docs/data-model.md:L36`
**Area:** docs
**Criterion:** Doc drift
**Impact:** Tiny: one sentence

The studio section says a signed-out visitor gets the template "computed in code at full capacity". Since
class-booking, `listUpcomingSessions` in `lib/dal/studio.ts:L83` fills each template session with
`fillCount(capacity, targetSpotsLeft)`, the same fill plan a new demo gets. The Bookings section of the same doc already
says so ("Signed out, the timetable computes the same numbers from the template"). Replace "at full capacity" with "with
the fill plan's bookings (`lib/studio/fill-plan.ts`)" so the two sections agree.

## Checked and clean

- **Authorization boundary.** Listed with `git diff --name-only --diff-filter=A`. Every new Server Action authorizes
  first through the DAL and scopes every read and write by `session.user.demoSessionId` (and `ownerUserId` for owner
  data), never by an id from the client:
  - `app/actions/attendance.ts`, `bookings.ts`, `dogs.ts`, `inbox.ts`, `contact.ts`, `studio/class-types.ts` and
    `studio/slots.ts` call `requireAdmin`, `requireOwner` or `requireUser` before any Prisma call.
  - `app/actions/auth.ts`: `signInWithPassword` and `createDemoAccount` are public on purpose, guarded by the throttle
    and by the cap with its per-IP limit. `switchDemoRole` calls `requireUser`, and `lib/auth/authorize-switch.ts`
    takes the target from the signed cookie and the database only.

  Pages and layouts:
  - Every page and layout under `/account`, `/dogs`, `/admin`, `/inbox` and `/book` (including both `generateMetadata`
    functions) calls `require*Page` before its DAL read. Each DAL module (`lib/dal/bookings.ts`, `dogs.ts`, `inbox.ts`,
    `admin.ts`) re-checks the role and fails closed.
  - The public pages read through `lib/dal/studio.ts`: the session's own rows, or the template with no database read.
  - `/contact` shows the form only to a signed-in user.

  Other entry points:
  - The one new route handler, `app/api/maintenance/purge-demos/route.ts`, authenticates with a bearer secret: at
    least 32 characters, compared with SHA-256 and `timingSafeEqual` (`lib/maintenance/maintenance-auth.ts`). It is
    left out of the proxy matcher, and nginx allows it only from localhost.
  - `proxy.ts` and `auth.config.ts` are a safety net only. The `jwt` and `session` callbacks in `auth.ts` and
    `auth.config.ts` end a demo at `expiresAt` from the token, and re-check the user every 5 minutes.

  Read: all of the files above, plus `lib/dal/index.ts`, `lib/auth/landing.ts` (`safeNextPath`) and the sign-in
  components.
- **Concurrency across features.** Booking locks the session row and then the dogs (`FOR UPDATE`). Studio edits take
  the `studio:<id>` advisory lock, then the sessions `FOR UPDATE` ordered by id. Dog removal locks the dog row and
  deletes its upcoming `BookingDog` rows without locking sessions. The demo-inbox mailer locks the demo session with
  `FOR NO KEY UPDATE`, which doesn't block foreign-key `KEY SHARE`. No lock-order inversion between booking,
  admin-timetable, dog-profiles and demo-inbox. Admin edits never delete a booked session; the NoAction foreign keys
  back that up. Read: `app/actions/bookings.ts`, `app/actions/dogs.ts`, `app/actions/studio/*`,
  `lib/admin/studio-locks.ts`, `lib/email/demo-inbox-mailer.ts`.
- **Migrations.** Read all 7 in order (`20261218153000_demo_auth` through `20261220094341_admin_timetable`), plus the
  base `20261218000000_init`, the base and new `prisma/seed.ts`, and `migration_lock.toml`, whose diff is only the
  header comment.
  - `demo_auth` runs `DELETE FROM "User"` and adds `demoSessionId NOT NULL` with no default. The only production row is
    the old seed's shared admin (`admin@nama-stay.demo`), so nothing visitor-owned is lost. The migration is accepted
    by name in `docs/releases/v0.2.0/accepted` (chore accept-demo-auth-migration). Old v0.1 JWTs have no
    `demoSessionId`, so the new `jwt` callback signs them out.
  - `contact_form`: `ALTER TYPE ... ADD VALUE` is not used in the same migration, and `DROP NOT NULL` is safe.
  - `admin_timetable` only adds nullable columns.
  - No backfill is needed. The deploy order in `docs/deployment.md` (`db:deploy:server`, then `build:deploy:server`)
    still holds.
- **Config and deploy.** The code reads `DATABASE_URL`, `AUTH_SECRET` (also the IP-hash key), `MAINTENANCE_SECRET`,
  `NEXT_PUBLIC_SITE_URL`, `SOURCE_CODE_URL` and `NODE_ENV`; Auth.js reads `AUTH_URL`. All of them are in `.env.example`
  and in the `env_production` list in `docs/deployment.md`. `MAINTENANCE_SECRET` is new for this release and fails
  closed (401) until it is set. The cron, header file and nginx location are in `deploy/demo-maintenance.md`. There
  are no uploads, so there is no uploads path. `next.config.ts` only adds an `X-Robots-Tag` header.
  `instrumentation.ts` logs no headers or query strings. Expo and Electron checks are not applicable. Exception: the
  Cloudflare real-IP gap above.
- **Features fit together.**
  - Navigation (`lib/site/navigation.ts`) reaches every new page: `/book` through the timetable cards and the
    accessibility statement through the footer. No routes conflict.
  - The booking flash cookie's class-name limit (100) is above the admin's class-name limit (60), and the dog flash
    uses `DOG_NAME_MAX`, so admin renames can't break the flashes.
  - Archived class types and slots keep their sessions visible on the timetable and in My bookings, as intended.
  - The signed-out slot links (`lib/bookings/links.ts`) match the sessions a new demo generates.
  - Read: `lib/bookings/flash.ts`, `lib/dogs/flash.ts`, `app/account/page.tsx`, `app/timetable/page.tsx`,
    `lib/studio/clone-template.ts`, `lib/studio/generate-sessions.ts`.
- **Doc drift.** Checked every model and every changed field in `prisma/schema.prisma` against `docs/data-model.md`:
  `DemoSession`, `User`, `LoginAttempt` (nullable `email`, `demoSessionId`), `ClassType` and `WeeklySlot`
  (`archivedAt`), `Instructor`, `ClassSession`, `Dog`, `Booking`, `BookingDog` (`attendance`, `attendanceMarkedAt`)
  and `DemoEmail`. All match except the advisory above. The `CLAUDE.md` project state (demo sessions, `demo-switch`,
  throttle location, seed creates no users) matches the code. All ten MVP features in `docs/feature-list.md` have a
  folder in `docs/features/` and code in this release. The table carries no done markers, so there is nothing
  marked done that isn't done.
- **Public exposure.**
  - The Auth.js callbacks are throttled inside `authorize` and `authorizeSwitch`, so a direct POST is limited too.
  - Sign-in errors are generic, and an expired demo looks like a wrong password.
  - Error pages show no message or digest (`app/error.tsx`, `app/global-error.tsx`). Actions return generic `SERVER`
    messages.
  - Dynamic pages: the root layout reads the session, so nothing personal is prerendered or cached.
  - The contact form has its honeypot and rate limit. The contact page's JSON-LD escapes `<`.
  - The purge route is localhost-only behind its secret.
  - Exception: the per-IP keys above.
- **Open advisories.** Read the demo-auth and demo-maintenance security reviews' IP notes (`git grep`). The IPv6 /64
  bucketing advisory combines with the Cloudflare finding: it would merge Cloudflare's IPv6 origin connections even
  further if the origin ever gains an AAAA record. Folded into the blocking finding rather than raised again.
- **Project checklist.** `.claude/release-review-checklist.md` exists but holds only the commented-out examples, so
  there are no P items to report.

## Risk files read

86 of 86, all read in full (diff and whole file) in this run, grouped by area:

- **Auth (17):** `auth.ts`, `auth.config.ts`, `proxy.ts`, `types/next-auth.d.ts`, `lib/auth/authorize.ts`,
  `lib/auth/authorize-switch.ts`, `lib/auth/client-ip.ts`, `lib/auth/errors.ts`, `lib/auth/landing.ts`,
  `lib/auth/login-throttle.ts`, `lib/auth/messages.ts`, `lib/auth/sign-in-form.ts`, `lib/auth/sign-in-notice.ts`,
  `app/actions/auth.ts`, `app/sign-in/page.tsx`, `app/sign-in/_components/SignInPanel.tsx`,
  `app/sign-in/_components/SignInForm.tsx`
- **Demo session (6):** `app/sign-in/_components/DemoCredentials.tsx`, `app/sign-in/_components/CreateDemoCard.tsx`,
  `components/SwitchRoleButton.tsx`, `lib/demo/create-demo-session.ts`, `lib/studio/clone-template.ts`,
  `lib/studio/generate-sessions.ts`
- **DAL (6):** `lib/dal/index.ts`, `lib/dal/studio.ts`, `lib/dal/bookings.ts`, `lib/dal/dogs.ts`, `lib/dal/inbox.ts`,
  `lib/dal/admin.ts`
- **Server Actions (7):** `app/actions/attendance.ts`, `app/actions/bookings.ts`, `app/actions/contact.ts`,
  `app/actions/dogs.ts`, `app/actions/inbox.ts`, `app/actions/studio/class-types.ts`, `app/actions/studio/slots.ts`
- **Admin and booking rules (14):** `lib/admin/studio-locks.ts`, `lib/admin/studio-rules.ts`,
  `lib/admin/studio-outcome.ts`, `lib/admin/class-type-form.ts`, `lib/admin/slot-form.ts`, `lib/admin/slug.ts`,
  `lib/admin/paths.ts`, `lib/admin/week.ts`, `lib/bookings/booking-rules.ts`, `lib/bookings/links.ts`,
  `lib/bookings/flash.ts`, `lib/dogs/dog-form.ts`, `lib/dogs/dog-rules.ts`, `lib/dogs/flash.ts`
- **Personal data, email and contact (8):** `lib/email/mailer.ts`, `lib/email/demo-inbox-mailer.ts`,
  `lib/email/send-owner-email.ts`, `lib/email/message.ts`, `lib/email/booking-emails.ts`,
  `lib/contact/contact-form.ts`, `lib/contact/contact-emails.ts`, `app/account/_components/BookingFlash.tsx`
- **Gated pages and layouts (17):** `app/account/layout.tsx`, `app/account/page.tsx`, `app/admin/layout.tsx`,
  `app/admin/page.tsx`, `app/admin/classes/page.tsx`, `app/admin/sessions/[id]/page.tsx`, `app/book/[id]/page.tsx`,
  `app/book/page.tsx`, `app/dogs/layout.tsx`, `app/dogs/page.tsx`, `app/dogs/new/page.tsx`,
  `app/dogs/[id]/edit/page.tsx`, `app/inbox/layout.tsx`, `app/inbox/page.tsx`, `app/inbox/[id]/page.tsx`,
  `app/contact/page.tsx`, `app/timetable/page.tsx`
- **Shared UI reading the session (3):** `app/layout.tsx`, `components/SiteHeader.tsx`, `components/SiteFooter.tsx`
- **Public entry points and config (7):** `app/api/maintenance/purge-demos/route.ts`,
  `lib/maintenance/maintenance-auth.ts`, `lib/demo/purge-expired-demos.ts`, `deploy/demo-maintenance.md`,
  `next.config.ts`, `instrumentation.ts`, `lib/site/source-code.ts`
- **Database (11):** `prisma/schema.prisma`, `prisma/seed.ts`, `lib/prisma.ts`, `prisma/migrations/migration_lock.toml`,
  `prisma/migrations/20261218153000_demo_auth/migration.sql`,
  `prisma/migrations/20261219094617_studio_schema/migration.sql`,
  `prisma/migrations/20261219160019_dog_profiles/migration.sql`,
  `prisma/migrations/20261219191739_class_booking/migration.sql`,
  `prisma/migrations/20261219210125_demo_inbox/migration.sql`,
  `prisma/migrations/20261219231000_contact_form/migration.sql`,
  `prisma/migrations/20261220094341_admin_timetable/migration.sql`

Also read for context (not risk files): `lib/site/site-url.ts`, `lib/site/navigation.ts`, `components/FooterByPath.tsx`,
`app/robots.ts`, `scripts/a11y-server.mjs` (drops only a local `_a11y_test` database), `package.json`, and the
kit-managed `deploy/nginx-vhost.conf` and `deploy/ecosystem.config.example.js`. The kit-managed files were read only to
confirm what the app's code assumes; no findings are raised against them.

## Not covered

- `scripts/.deploy.env` (gitignored, on Kit's machine): I couldn't check that `NEXT_PUBLIC_SITE_URL` is in
  `REQUIRED_BUILD_ENV`. That rests on `docs/deployment.md` only.
- The live server's nginx and Cloudflare settings. The blocking finding rests on the repo's deploy docs and runbook. If
  the server's nginx already has `real_ip` set for Cloudflare outside the documented set-up, the fix is only to
  document it.
- Client components that only render or call actions, without handling data themselves (`components/ui/*`, the admin
  and booking form components), were not read line by line. Each action they call re-checks the session and its
  inputs on the server.
