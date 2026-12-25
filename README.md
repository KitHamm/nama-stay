# Nama-Stay

Sit. Stay. Stretch. A fictional "yoga for dogs" booking studio, built as a public portfolio demo.

## What it is

Nama-Stay is a deadpan demo site for prospective clients and employers. The joke lives in the copy and brand; the
engineering is built as it would be for a real client. Visitors browse classes, dog owners book sessions through a
one-click demo sign-in, and a studio admin manages the timetable. No real data, emails or payments.

## Stack

| Part      | Choice                             |
| --------- | ---------------------------------- |
| Framework | Next.js 16 (App Router), React 19  |
| Language  | TypeScript                         |
| Styling   | Tailwind CSS v4                    |
| Database  | PostgreSQL with Prisma 7           |
| Auth      | Auth.js (next-auth v5) credentials |
| Tests     | Vitest (unit and integration)      |

## Running it locally

1. `npm install`
2. Copy `.env.example` to `.env.local` and fill it in.
3. `docker compose --env-file .env.local up -d --wait postgres`, then `npm run migrate` and `npm run db:seed`.
4. `npm run dev` (http://localhost:3000)

Other commands: `npm run checks` (types and lint), `npm test`, `npm run test:integration`, `npm run build`.

## Plan

<!-- kit:plan -->

- **MVP** (about two weeks from the first ship): demo-auth, studio-schema, public-pages, timetable, dog-profiles, class-booking, demo-inbox, contact-form, admin-timetable, demo-maintenance
- **v1** (a week after MVP): waitlist, admin-cancel-session, special-sessions, gallery-page, pose-quiz
- **v2** (not scheduled): stripe-test-mode, real-email-provider, owner-attendance

Detail in [docs/feature-list.md](docs/feature-list.md).
<!-- /kit:plan -->

## Project tracker

<!-- kit:tracker -->

| Item                       | Phase | Status  | Detail                                                       |
| -------------------------- | ----- | ------- | ------------------------------------------------------------ |
| demo-auth                  | MVP   | merged  | Credentials auth, demo sign-in, roles                        |
| studio-schema              | MVP   | merged  | Studio data model, template timetable and generated sessions |
| public-pages               | MVP   | merged  | Home, classes, instructors, FAQ, notices                     |
| timetable                  | MVP   | merged  | Public weekly timetable (class-timetable)                    |
| dog-profiles               | MVP   | merged  | Owners manage their dogs                                     |
| class-booking              | MVP   | merged  | Booking with capacity and cancel                             |
| demo-inbox                 | MVP   | merged  | In-app inbox for emails                                      |
| contact-form               | MVP   | merged  | Rate-limited form to the inbox                               |
| admin-timetable            | MVP   | merged  | Admin schedule and attendance                                |
| demo-maintenance           | MVP   | merged  | Scheduled purge and reseed                                   |
| waitlist                   | v1    | merged  | Join, hold, claim and decline spots                          |
| admin-cancel-session       | v1    | merged  | Admin cancels a session, owner notified                      |
| special-sessions           | v1    | merged  | One-off dated sessions alongside the weekly schedule         |
| gallery-page               | v1    | merged  | Gallery with lightbox                                        |
| pose-quiz                  | v1    | planned | Shareable dog pose quiz                                      |
| stripe-test-mode           | v2    | planned | Stripe test-mode payments                                    |
| real-email-provider        | v2    | planned | Real email behind a flag                                     |
| owner-attendance           | v2    | planned | Owner counts as a spot                                       |
| project-scaffold           | -     | merged  | Lands the app scaffold on dev                                |
| readme-no-usage            | -     | merged  | Keep token usage and cost out of the README                  |
| update-project-kit-0-47-2  | -     | merged  | Update project-kit to 0.47.2 and apply its changelog         |
| update-project-kit-0-50-0  | -     | merged  | Update project-kit to 0.50.0: security headers, health route |
| override-effect-audit      | -     | merged  | Override effect to 3.22.1 to clear the npm audit advisory    |
| accept-demo-auth-migration | -     | merged  | Accept the demo_auth migration for v0.2.0                    |
| document-nginx-real-ip     | -     | merged  | Document the nginx real_ip step for Cloudflare               |
| advisory-doc-drift         | -     | merged  | Fix doc drift from the v0.2.0 release review                 |

<!-- /kit:tracker -->

<!-- kit:usage off -->

## Docs

- [docs/README.md](docs/README.md)
- [docs/project-description.md](docs/project-description.md)
- [docs/feature-list.md](docs/feature-list.md)
- [docs/project-standards.md](docs/project-standards.md)
