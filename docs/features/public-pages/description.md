# Public pages

## Purpose
Kit's idea (feature list, MVP): the public face of the studio. Home (with a gallery strip), Classes, Instructors, FAQ,
and the Demo notice and privacy page; the site-wide demo banner, footer disclaimer, noindex, and a short accessibility
statement. It replaces the temporary `SiteHeader` with the designed topbar, drawer and footer, and adds the 404 and
error pages and automated accessibility checks.

## Users and access
- Public visitors (signed out): read every page in this feature. Studio content comes from the in-code template.
- Signed-in dog owners and studio admins: read the same pages, but Home, Classes and Instructors show their own demo
  session's class types and instructors (through the existing DAL: `listClassTypes`, `listInstructors`), so an
  admin's later edits appear on the public site. Their header changes (see UI). Nothing here writes data.

## Scope
### In
- Pages: Home (hero, intro, class cards, gallery strip, testimonials, closing call to action), Classes, Instructors,
  FAQ, Demo notice and privacy (`/demo-notice`), Accessibility statement (`/accessibility`), 404 (`not-found`) and
  error pages (route error and global error).
- Site chrome: demo banner, designed topbar with desktop nav and mobile drawer (signed-out, owner and admin variants),
  footer (full public footer, and the design's compact footer on admin pages). Replaces `components/SiteHeader.tsx`
  and keeps the existing role switch and sign-out.
- Static images in `public/images/` for the 4 classes, 4 instructors, the hero and the 5 gallery items.
- noindex and basic SEO hygiene (see Rules).
- A public, optional source-code URL setting (env var, documented in `.env.example`).
- Automated accessibility checks: Playwright with axe, a new "accessibility" gate check.

### Out
- Timetable, Contact, Gallery page, dog, booking and inbox pages, and their links (their own features add them).
- The design's `/design-system`, screen gallery and state index pages.
- A "reset demo data" action.
- A sitemap.

## User journeys
- **Visitor lands on Home.** Sees the demo banner, the hero (wordmark, "Sit. Stay. Stretch.", lead, "See the classes"
  primary and "Try the demo" secondary), the intro, four class cards (each links to its section on Classes), the
  gallery strip, two testimonials and a closing "Your dog is welcome on the mat." card whose button is "Try the demo"
  (`/sign-in`).
- **Visitor browses.** Classes lists each class with blurb, who it is for, duration, capacity (dogs, or dog and owner
  pairs for Doga), what the owner does, badges and image; each has an anchor (`/classes#puppy-flow`). Instructors shows
  four portraits with name, role and bio. FAQ is an accessible accordion.
- **Visitor on a phone** opens the drawer from the menu button, moves through links by keyboard or touch, closes it
  with the close button or Escape; focus returns to the menu button.
- **Visitor reads the Demo notice** (from the banner, footer or FAQ): what this is, what is stored, what is not, the
  source code (when configured), and how to start fresh.
- **Signed-in owner** sees the owner nav (Classes, Instructors, FAQ, My account), their name, the role switch and Sign
  out. **Signed-in admin** sees the admin topbar style with Studio admin and a link back to the public site, their
  name, the role switch and Sign out, and the compact footer on admin pages.
- **Wrong address:** the 404 page ("This page is not on the mat.") with "Go to the home page" and "See the classes".
- **Server error:** the error page ("Something went wrong on our side.") with "Try again" and "Go to the home page".
  The visitor never sees error details; the error is logged server-side with the project logger.
- **Demo session expired while browsing:** the pages fall back to the signed-out view (the DAL already does this).

## Rules and edge cases
- **Only link what exists.** Header, drawer and footer links come from one list per role, and this feature lists only
  pages that are built: Classes, Instructors, FAQ, Demo notice, Accessibility, Sign in, My account (`/account`) and
  Studio admin (`/admin`). No link or call to action may point at a page that does not exist yet. The timetable
  feature later swaps the Home CTAs back to the design's "View timetable" and adds "See sessions" on Classes; each
  later feature adds its own nav links.
- **FAQ content lives in one typed list.** It ships the design's answers that are true today and leaves out "Can I
  cancel a booking?" (class-booking adds it with the rule it settles on) and the "Another question? Contact the
  studio" card (contact-form adds it).
- **No reset button.** The design's "Start again: Reset demo data" becomes copy: a demo deletes itself 24 hours after
  it is created; to start fresh, sign out and create a new demo from Sign in.
- **Demo notice must be true.** "What is stored" says what the app really keeps: the demo session's generated owner
  and admin logins (bcrypt-hashed password), a keyed hash of the creating IP address (never the plain IP) for the
  creation limit, short-lived sign-in throttle records (about 15 minutes), and the sandbox data the visitor creates;
  all of a demo's data is deleted 24 hours after creation. "What is not stored": no tracking, analytics or advertising
  cookies (only the sign-in session cookie), no real emails, no photo uploads. Asks visitors not to enter real
  personal details.
- **Testimonials** are kept as designed: static invented quotes on a clearly fictional site, with no review structured
  data.
- **Source code links** (footer, Demo notice, Accessibility) render only when the public source URL setting is set,
  so nothing 404s while the repo is private. The design's "Design system" footer link is dropped.
- **noindex:** `robots` metadata `noindex, nofollow` in the root layout and an `X-Robots-Tag: noindex, nofollow`
  header on every response. `robots.txt` allows crawling (so crawlers can read the noindex) and lists no sitemap.
  SEO hygiene is still shown: per-page titles and descriptions, canonical URLs on the public hostname, Open Graph
  basics, one `h1` per page, semantic landmarks.
- **Accessibility statement** (`/accessibility`): target WCAG 2.2 AA; how it is tested (axe checks on every public
  page at desktop and phone widths, a manual keyboard pass); known limitations (none known at launch, or listed
  honestly); how to report a problem: as an issue on the source repository when the source URL is set, otherwise via
  the contact details on kitmakesthings.com. It states only testing that really happens.
- **Images are required for the build.** Kit generates them with AI from the design's descriptions and drops them in
  before the build; if any are missing when the builder reaches that step, it stops and asks Kit. Alt text is the
  design's description (already in the template for classes and instructors; hero and gallery alt text sit in a typed
  content constant). The gallery strip scrolls sideways on phones and is a five-column grid from 48rem, keyboard
  scrollable.
- **Rendering:** pages render per request because they read the session; the signed-out path never touches the
  database, so it stays cheap on the droplet. Images use `next/image` with fixed sizes and the hero is prioritised,
  aiming at Lighthouse 90+.
- **Accessibility checks:** Playwright starts the app itself against `postgres_test` and runs axe (WCAG 2.2 AA rules)
  on every page in this feature, signed out, at a desktop and a 375px viewport, plus Home signed in as owner and as
  admin (header and drawer variants), with the drawer open on the phone viewport. Chromium only. Any violation fails
  the check.

## Data
- No new models, migrations or writes. Reads class types and instructors through the existing DAL.
- Image files are added under `public/images/` (classes and instructors at the paths the template already names, plus
  home hero and gallery), converted to webp at fixed sizes. No scraped photos.
- New optional public env var for the source code URL, in `.env.example`.

## Security and privacy
- Read-only pages, no forms and no new endpoints. Studio reads stay behind the DAL, filtered by the server session's
  `demoSessionId`.
- The error page shows no stack or message to the visitor; details go to the server log only.
- No analytics, trackers or third-party scripts. Fonts stay self-hosted through `next/font`.
- External links (source repo, kitmakesthings.com) use `rel="noopener"`.
- The `.example` studio email is a reserved, undeliverable domain: no real address is published.

## UI and content
- Copy is the design's text, with the changes listed under Design. Tone stays deadpan; the banner, notices and error
  pages stay plain and clear.
- Demo banner on every page: "Nama-Stay is a fictional demo. There are no real classes, dogs or emails. Read the demo
  notice".
- The current page's nav link carries `aria-current="page"`. Every page has a skip link to main content.
- Uses the design's tokens (`docs/design/nama-stay/tokens.md`) and the existing `components/ui` kit.

## Design
Screens: docs/design/nama-stay/01-nama-stay-sit-stay-stretch.html (chrome: demo banner, topbar, drawer, public and
admin footers; Home; Classes; Instructors; FAQ; Demo notice; 404; error). Accessibility has no design and follows the
Demo notice prose layout.
Differs from the design:
- Hero CTAs are "See the classes" and "Try the demo" (not "View timetable"); the closing CTA button is "Try the demo".
- Classes has no "See sessions" button yet.
- Nav, drawer and footer leave out Timetable, Contact, My dogs, Inbox and admin schedule links; owner nav adds
  Instructors and FAQ and "My account"; admin nav is Studio admin plus a link to the public site.
- Signed-in header shows the user's real name and keeps the role switch.
- FAQ drops the cancel answer and the Contact card.
- Demo notice replaces "Reset demo data" with copy, and its "What is stored" list matches the real app.
- Footer drops the Design system link; source links appear only when configured.
- 404 secondary button is "See the classes" (not "View timetable").
- Real images replace the placeholders; the gallery's "image placeholders" label becomes a real gallery label.

## Done when
- Every page loads signed out and signed in (owner and admin) and shows the right header, nav and footer, with no
  link to an unbuilt page.
- An admin edit to a class type in a demo session (made directly in the database for now) shows on that visitor's
  Classes page and not on another visitor's or the signed-out view.
- The drawer opens, traps focus, closes on Escape and returns focus, on a 375px screen.
- View source shows `noindex, nofollow`, response headers show `X-Robots-Tag`, `/robots.txt` allows all with no
  sitemap.
- An unknown URL shows the designed 404; a thrown error shows the designed error page with no details.
- Source links are hidden with the env var unset and appear with it set.
- The new accessibility gate check passes: no axe violations on any page at desktop and 375px.
- Lighthouse on Home and Classes scores 90+ in every category except SEO (which noindex lowers by design).

## Open questions
