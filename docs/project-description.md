# Nama-Stay

## Purpose
Nama-Stay is a fictional, deadpan "yoga for dogs" booking studio. Tagline: "Sit. Stay. Stretch."

It is a public portfolio demo for prospective employers and clients. The joke lives in the copy and brand; the engineering is serious and built as it would be for a real client. The site is hosted and linked from Kit's personal site, and the code is public on GitHub as a code example.

## Client and audience
- Primary audience: prospective clients (small service businesses) who click through from Kit's site and judge the result, and prospective employers who read the repo and judge the engineering.
- The fictional studio's own audience: dog owners wanting calm, wellbeing-focused classes.

## Users
- Public visitors: browse classes, instructors, gallery, FAQ, contact.
- Dog owners (demo account, one-click sign-in): manage owner and dog profiles, book classes, see their bookings.
- Studio admin (demo account, one-click sign-in): manage the timetable, see bookings per class.

## Success
- Live and linked from Kit's personal site and GitHub profile.
- CI green, Lighthouse 90+ across the board, accessibility checks passing.
- Kit would happily send it to any employer or client.
- No analytics: success is a quality bar, not traffic numbers.

## Timeline and constraints
- Must be finishable in a week or two of effort; small and polished beats big and half-built.
- No real data, no real emails, no payments in the MVP.

## Content and brand
- Name: Nama-Stay. Tagline: "Sit. Stay. Stretch."
- Look: calm and zen. Soft colours, lots of space, light-weight wordmark.
- Tone: deadpan, a straight-faced real studio. Humour in copy only; forms, errors and confirmations stay clear.
- Class ideas: Puppy Flow, Senior Dog Gentle Stretch, Anxious Dog Calm Class, Doga (dog and owner together).
- Imagery: own, properly licensed or AI-generated; no scraped photos.

## Integrations
- No email provider: a "demo inbox" page shows the emails that would have been sent, behind a small interface so a real provider is a one-file swap.
- Contact form: validated, rate limited and spam-protected (honeypot); submissions land in the demo inbox, nothing is emailed.
- Analytics: none. Payments: none in MVP (Stripe test mode possible later).

## Legal and privacy
- Fictional business; footer and banner say it is a demo. noindex.
- One short "Demo notice and privacy" page: it is a fictional demo, what is stored (throwaway sandbox data, deleted after 24 hours), no tracking, link to the repo. No fake terms or cookie policy.
- Accessibility target: WCAG 2.2 AA (axe in CI, manual keyboard pass, short accessibility statement in the footer).
- Demo data resets on a schedule.

## SEO
- noindex (it must not compete with Kit's real site). Basic SEO hygiene still implemented to show it.

## Demo accounts
- The admin demo account is shared and reseeded on a schedule.
- Owner demo: each one-click owner login creates a fresh throwaway sandbox owner (own dogs and bookings, isolated from other visitors), purged after 24 hours by a scheduled cleanup job, with a cap on how many sandboxes can exist at once. Chosen over a shared owner account for a cleaner demo; costs more build effort (isolation, cleanup, abuse cap).

## Booking model
- Admin defines class types and a repeating weekly schedule; each dated occurrence is a session with its own capacity and bookings. One-off special sessions are v1.
- A booking is made by an owner for one or more of their dogs; each dog takes one spot of the session's capacity. Cancelling can release some or all dogs. Doga is a class type flagged owner-attends (the owner is not counted separately in the MVP).

## Pages
- MVP: Home (with a gallery strip), Classes, Instructors, FAQ, Contact. A full Gallery page is v1.

## Media
- No uploads. Gallery and instructor photos are static seeded images; dog profiles use name, breed and a chosen avatar/illustration.

## Technical setup
- Stack: next (standard kit Next.js stack)
- Name: nama-stay
- Public hostname: nama-stay.kitmakesthings.com (subdomain of Kit's personal site)
- Auth: real credentials auth (hashed passwords, sessions, role checks); one-click seeded demo logins for owner and admin; no registration flow
- Database: yes, Postgres (users, owners, dogs, class types, weekly schedule, sessions, bookings, demo emails)
- Installable web app: no
- Local domain and dev port: nama-stay.local; port allocated by the scaffold per the standards
- Git remote: git@github.com:KitHamm/nama-stay.git (private to start; Kit makes it public after reviewing)
- Docs kept out of the public repo: docs/project-tracker.md, token and cost files, the designer prompt and raw design source. Standards, description, feature list and feature folders stay public.

## Hosting and care
- Hosted by Kit on one of his droplets at nama-stay.kitmakesthings.com and linked from his personal site.
- Scheduled jobs (host cron): reseed the shared admin account's data, and purge sandboxes older than 24 hours.
- Limits: class sessions have a capacity of 8 dogs (6 for Doga), sessions are generated 4 weeks ahead; at most 200 live sandboxes, and 5 sandbox creations per hour per IP.
- No ongoing client care: it is a demo; Kit keeps dependencies and CI green.

## Open questions
- None.
