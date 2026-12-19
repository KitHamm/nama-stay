# Public pages

## Purpose
Kit's idea (feature list, MVP): the public face of the studio. Home (with a gallery strip), Classes, Instructors, FAQ,
and the Demo notice and privacy page; the site-wide demo banner, footer disclaimer, noindex, and a short accessibility
statement. It replaces the temporary `SiteHeader` with the designed topbar, drawer and footer.

## Users and access
- Public visitors (signed out): read every page in this feature. Studio content comes from the in-code template.
- Signed-in dog owners and studio admins: read the same pages, but Home, Classes and Instructors show their own demo
  session's class types and instructors (through the existing DAL: `listClassTypes`, `listInstructors`), so an
  admin's later edits appear on the public site. Nothing here writes data.

## Scope
### In
- Pages: Home (hero, intro, class cards, gallery strip, closing call to action), Classes, Instructors, FAQ, Demo
  notice and privacy (`/demo-notice`), Accessibility statement (`/accessibility`).
- Site chrome: demo banner, designed topbar with desktop nav and mobile drawer, footer with disclaimer. Replaces
  `components/SiteHeader.tsx`.
- Static images in `public/images/` for the 4 classes, 4 instructors, the hero and the 5 gallery items, at the paths
  the template already names.
- Automated accessibility checks: Playwright with axe on every page this feature adds, wired into the gate and CI.

### Out
- Timetable, Contact, Gallery page, dog and booking pages (their own features).
- A "reset demo data" action (see Rules).

## User journeys

## Rules and edge cases
- **Only link what exists.** Header, drawer and footer links come from one list, and this feature lists only pages
  that are built: Classes, Instructors, FAQ, Demo notice, Accessibility, Sign in, and for signed-in users their
  account or admin page. Timetable, Contact, Inbox and the rest add their own links when their features land. No link
  or call to action may point at a page that does not exist yet.
- **No reset button.** The design's "Start again: Reset demo data" becomes copy: a demo deletes itself 24 hours after
  it is created; to start fresh, sign out and create a new demo from Sign in.

## Data
- No new models or writes. Reads class types and instructors through the existing DAL.
- Image files are added under `public/images/` (classes, instructors, home). Kit generates them with AI from the
  design's descriptions (which are already the alt text) and drops them in before the build; the build converts them
  to webp at fixed sizes. No scraped photos.

## Security and privacy

## UI and content

## Design
Screens:
Differs from the design:

## Done when
- Every page in this feature passes the axe checks at desktop and 375px wide.

## Open questions
- Home testimonials ("What owners say"): in or out?
- Home hero and closing CTAs point at the Timetable in the design: what do they say until it exists?
- noindex: how (meta, header, robots.txt) and is there a sitemap?
- Not-found and error pages: in this feature?
- Rendering: can public pages be static, given the header reads the session?
- Demo notice "what is stored": must match reality (hashed IP, generated logins, 15-minute throttle records).
- Accessibility statement: content, and how to report a problem.
- Footer: "Find us (not really)" address block, design-system link, source code link URL.
- Signed-in nav: what owners and admins see in the header.
- FAQ answers that promise unbuilt behaviour (cancel up to 12 hours before; reply in the demo inbox).
- Classes page "See sessions" button links to the timetable.
- Axe checks: how they run in the gate (a new STEPS_CHECKS entry?).
