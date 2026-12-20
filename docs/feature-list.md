# Nama-Stay: feature list

## MVP
Target: about two weeks of focused work from the first `/ship`.
| Feature | What it does | Depends on | Size |
| --- | --- | --- | --- |
| demo-auth | Credentials auth (bcrypt, JWT sessions, role checks, login throttling); no registration: visitors create a 24-hour demo session with its own owner and admin logins, behind a cap and a rate limit; role switch | none | M |
| studio-schema | Studio data model and the template studio in code: class types, instructors, weekly schedule and dated sessions (generated 4 weeks ahead when a demo session is created), capacities; copied into every demo session | demo-auth | M |
| public-pages | Home (with gallery strip), Classes, Instructors, FAQ, Demo notice and privacy; demo banner, footer disclaimer, noindex, accessibility statement | studio-schema | M |
| timetable | Public weekly timetable of upcoming sessions with remaining spots | studio-schema | M |
| dog-profiles | Owner adds, edits and removes their dogs (name, breed, age, notes, avatar) | demo-auth | S |
| class-booking | Owner books a session for one or more dogs, with capacity enforcement, double-booking protection, and a "my bookings" page with cancel | timetable, dog-profiles | L |
| demo-inbox | Email interface with a demo-inbox implementation; booking confirmation and cancellation emails, and the contact form, appear on an in-app inbox page | class-booking | M |
| contact-form | Validated, honeypot- and rate-limited form that writes to the demo inbox | demo-inbox | S |
| admin-timetable | Admin views and edits class types and the weekly schedule, sees bookings per session, and views attendance | class-booking | M |
| demo-maintenance | Scheduled job: purge demo sessions past their expiry. No regeneration job: a demo's sessions are generated 4 weeks ahead when it is created, and it lives 24 hours | demo-auth, studio-schema | S |

## v1
Target: a week after MVP, only if the MVP is polished.
| Feature | What it does | Depends on | Size |
| --- | --- | --- | --- |
| waitlist | Full sessions offer a waitlist; a freed spot notifies the next owner via the demo inbox | class-booking | M |
| admin-cancel-session | Admin cancels a session and attendees are notified via the demo inbox | admin-timetable, demo-inbox | S |
| special-sessions | One-off dated sessions alongside the weekly schedule | admin-timetable | M |
| gallery-page | Full gallery page with accessible lightbox | public-pages | S |
| pose-quiz | "Which yoga pose is your dog?" quiz with shareable result | public-pages | S |

## v2
Target: not scheduled.
| Feature | What it does | Depends on | Size |
| --- | --- | --- | --- |
| stripe-test-mode | Pay-to-book in Stripe test mode with a clear demo notice | class-booking | M |
| real-email-provider | Swap the demo inbox for a real provider (one-file change) behind a flag | demo-inbox | S |
| owner-attendance | Count the owner as a separate spot in Doga classes | class-booking | M |

## Not planned
- Public registration: deliberately left out of the demo; the README explains what it would involve.
- Dog photo uploads: a public upload endpoint invites abuse and needs moderation.
- Analytics: success is a quality bar, not traffic numbers.
- Fake terms and cookie policy: one honest demo notice and privacy page instead.
