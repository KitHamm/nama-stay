Reviewed commit: 6643715df4e97814d8747316c0dad7c971dade33
Main base: 99ae31fc458d71bbd4527acc27853859830390f1
Scope: since c0d8135f18b9f4c20920287b43f8b0c810f15467

# Release review: dev into main

## Summary

v0.2.0 is the first real release. It takes `main` from the scaffold to the full MVP: demo-auth, studio-schema,
public-pages, class-timetable, dog-profiles, class-booking, demo-inbox, contact-form, admin-timetable and
demo-maintenance, plus five chores and now the fix document-nginx-real-ip. Since the last reviewed commit
(`c0d8135`) only docs changed: the fix adds step 7 to the one-time server set-up in `docs/deployment.md`, which restores
the visitor IP behind Cloudflare with `set_real_ip_from` and `real_ip_header CF-Connecting-IP`. The fix notes that the
live nginx already has this. That clears the one earlier blocking finding. No application code, migration or config
changed, and the full-review results from the previous run still hold. Safe to merge.

## Previous findings

- **Per-IP limits key on the Cloudflare edge address, not the visitor**: **Fixed**. `docs/deployment.md:L27-30` now
  has step 7: `set_real_ip_from` for each published Cloudflare range, `real_ip_header CF-Connecting-IP;`, and a note to
  refresh the ranges. `docs/fixes/document-nginx-real-ip/fix.md` records that production nginx already has `real_ip`
  set, so the server needs no change. That matches the earlier report's caveat ("if the server's nginx already has
  `real_ip` set ... the fix is only to document it"). I checked the step against the maintenance block in
  `deploy/demo-maintenance.md:L50-60`. The nginx realip module rewrites `$remote_addr` only for connections from the
  trusted ranges, and Cloudflare overwrites any `CF-Connecting-IP` a client sends. So no request through Cloudflare can
  appear as `127.0.0.1` or `::1`, and `allow 127.0.0.1; deny all;` still gives the public hostname a 403. The cron
  calls the app port directly (`http://127.0.0.1:<port>`) and never goes through nginx, so it is unaffected.

## Findings

### [ADVISORY] Data model says the signed-out timetable is at full capacity

**File:** `docs/data-model.md:L36`
**Area:** docs
**Criterion:** Doc drift
**Impact:** Tiny: one sentence

Carried over from the previous run; still present at `6643715`. The studio section says a signed-out visitor gets the
template "computed in code at full capacity". Since class-booking, `listUpcomingSessions` in `lib/dal/studio.ts` fills
each template session with `fillCount(capacity, targetSpotsLeft)`, the same fill plan a new demo gets. The Bookings
section of the same doc already says so. Replace "at full capacity" with "with the fill plan's bookings
(`lib/studio/fill-plan.ts`)" so the two sections agree.

### [ADVISORY] Client IP convention doesn't name its dependency on nginx real_ip

**File:** `docs/engineering-conventions.md:L18`
**Area:** docs
**Criterion:** Doc drift
**Impact:** Tiny: one sentence in the doc, one in the comment

The earlier report suggested correcting the "IP as nginx saw it" wording along with the deployment step, but the fix
changed only `docs/deployment.md`. The convention ("read `X-Real-IP`, else the last `X-Forwarded-For` entry") and the
doc comment on `getClientIp` (`lib/auth/client-ip.ts:L4`, "The visitor's IP as nginx saw it") are both correct only
because nginx has `real_ip` set for Cloudflare. Without it, `$remote_addr` is the edge address. Add a clause to the
convention, such as "correct only with the nginx `real_ip` step for Cloudflare (`docs/deployment.md` step 7)", and the
same pointer to the comment, so whoever next touches the per-IP limits or the vhost sees the dependency.

## Checked and clean

- **Scope of the change.** I ran `git log --oneline c0d8135..6643715` and `git diff --stat` / `--name-status` with the
  exclusions. Outside `docs/` and `README.md` the diff is empty. `git diff --stat c0d8135..6643715 -- deploy/ lib/ app/
  prisma/` is also empty. Read: the diffs of `docs/deployment.md`, `README.md` (one tracker row),
  `docs/fixes/document-nginx-real-ip/fix.md` and `docs/releases/v0.2.0/{release.md,checks.json,state.json}`. The
  release checks passed at `c0d8135` (`checks.json`).
- **Authorization boundary.** No files added or changed outside docs since `c0d8135`. Carried over from the full review
  at `c0d8135`: every new Server Action (`app/actions/attendance.ts`, `bookings.ts`, `dogs.ts`, `inbox.ts`,
  `contact.ts`, `studio/class-types.ts`, `studio/slots.ts`) calls `requireAdmin`, `requireOwner` or `requireUser` before
  any Prisma call, and scopes by `session.user.demoSessionId`. `signInWithPassword` and `createDemoAccount` are public
  on purpose and throttled. Every gated page and layout calls `require*Page` first. The DAL modules re-check the role.
  The purge route (`app/api/maintenance/purge-demos/route.ts`) is authenticated by a bearer secret compared with
  `timingSafeEqual`, and nginx allows it only from localhost.
- **Migrations.** None added since `c0d8135`. Carried over: all 7 migrations were read in order at `c0d8135`. The
  destructive `demo_auth` migration deletes only the old seed's shared admin, and it is accepted in
  `docs/releases/v0.2.0/accepted`. No backfill is needed. The deploy order in `docs/deployment.md`
  (`db:deploy:server`, then `build:deploy:server`) is unchanged at `6643715` (read in this run).
- **Config and deploy.** Read `docs/deployment.md` and `deploy/demo-maintenance.md` in full in this run. The env list
  (`DATABASE_URL`, `AUTH_SECRET`, `AUTH_URL`, `NEXT_PUBLIC_SITE_URL`, `PORT`, `HOSTNAME`, `MAINTENANCE_SECRET`,
  optional `SOURCE_CODE_URL`) is unchanged and matches what the code reads (carried over from `c0d8135`). The new step 7
  is consistent with the maintenance location, as explained under Previous findings. No uploads. Expo and Electron
  checks are not applicable.
- **Features fit together.** No code changed since `c0d8135`. Carried over: navigation reaches every new page, no
  routes conflict, and the flash-cookie limits stay above the admin name limits.
- **Doc drift.** `docs/feature-list.md`, `docs/data-model.md`, `CLAUDE.md` and `prisma/schema.prisma` are unchanged
  since `c0d8135` (`git diff --name-only`). The full model-by-model check at `c0d8135` still holds, apart from the two
  advisories above. The README tracker row for document-nginx-real-ip matches the merged fix.
- **Public exposure.** With step 7, the per-IP limits (demo creation, sign-in lockout, role switch, contact sends) key
  on the real visitor. `X-Real-IP $remote_addr` (`deploy/nginx-vhost.conf:L61`, a kit-managed file read only for
  context) now carries the restored address, and `getClientIp` (`lib/auth/client-ip.ts`, read in this run) prefers it.
  The rest is carried over from `c0d8135`: generic sign-in and action errors, error pages without digests, nothing
  personal prerendered, and the contact honeypot and rate limit.
- **Open advisories.** The earlier IPv6 /64 bucketing advisory (demo-auth security review) was folded into the
  Cloudflare finding last run. With `real_ip` restoring visitor addresses it goes back to being a plain advisory, and
  nothing in this release makes it worse.
- **Project checklist.** `.claude/release-review-checklist.md` is unchanged and holds only commented-out examples, so
  there are no P items (carried over from `c0d8135`).

## Risk files read

0 of 0 in this run's scope: after the exclusions, no files changed between `c0d8135` and `6643715`. For the blocking
fix I read `docs/deployment.md` (diff and whole file), `deploy/demo-maintenance.md` (whole file) and
`lib/auth/client-ip.ts` (the `getClientIp` part).

Carried over from the full review at `c0d8135` (86 of 86, all read in full then):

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

## Not covered

- The live server's nginx: the fix states that `real_ip` is already set there. I can't see the server, so that rests on
  the fix doc.
- `scripts/.deploy.env` (gitignored): `NEXT_PUBLIC_SITE_URL` in `REQUIRED_BUILD_ENV` rests on `docs/deployment.md`
  only (carried over).
- Client components that only render or call actions (`components/ui/*`, the admin and booking form components) were
  not read line by line in either run. Each action they call re-checks the session and its inputs on the server.
