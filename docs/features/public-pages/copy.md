# Public pages: copy

Supplement to [plan.md](plan.md). The exact text for each page, taken from the design with the changes the description
lists. `**bold**` is `<strong>`; `[text](href)` is a link (`next/link` for internal paths, a plain `<a rel="noopener">`
for external ones). Typographic quotes and apostrophes as written here.

## Demo banner

Nama-Stay is a fictional demo. There are no real classes, dogs or emails. [Read the demo notice](/demo-notice)

## Footer (full)

Column 1, under the wordmark:
- Sit. Stay. Stretch.
- Nama-Stay is a fictional yoga studio for dogs, built as a portfolio demo.

Column 2, heading "Studio": the studio links from `lib/site/navigation.ts` (Classes, Instructors, FAQ).

Column 3, heading "Account": the account links for the visitor's role from `lib/site/navigation.ts`.

Column 4, heading "Find us (not really)":
- The Old Maltings, Harbour Lane
- Tuesday to Sunday, 09:00 to 19:00
- [hello@nama-stay.example](mailto:hello@nama-stay.example)

(one paragraph, lines separated by `<br />`)

Legal line: **This is a fictional demo.** No real studio, classes or dogs. Nothing is emailed and no tracking is used.
[Demo notice](/demo-notice) · [View the source code](SOURCE_CODE_URL) (the source link and its " · " only when
configured)

## Footer (compact, admin pages)

Nama-Stay is a fictional demo. [Demo notice](/demo-notice) · [Source code](SOURCE_CODE_URL) (the source link and its
" · " only when configured)

## Home

Hero:
- h1: the lockup image, alt "Nama-Stay"
- tagline: Sit. Stay. Stretch.
- lead: Downward Dog, but for actual dogs. Small classes, soft mats and a very low bar for success.
- buttons: "See the classes" (primary, `/classes`, with the arrow icon), "Try the demo" (secondary, `/sign-in`)

Intro:
- eyebrow: The studio
- h2: A quiet room, a soft mat, a dog.
- lead: Nama-Stay is a yoga studio for dogs. We offer four classes, each led by a qualified instructor and attended by
  dogs who may or may not take part. Both outcomes are fine.

Classes:
- eyebrow: Classes
- h2: Four ways to stretch
- quiet button: "All class details" (`/classes`, with the arrow icon)

Gallery: visually hidden h2 "Gallery"; the list's `aria-label` is "Studio gallery".

Testimonials: visually hidden h2 "What owners say".
- “Biscuit slept through the whole class. I have never seen him so engaged.” — Mara E., owner of Biscuit, a beagle
- “We came for the stretching. We stayed for the quiet.” — Dev P., owner of Moss, a Labrador aged eleven

(The quote text includes the curly quotes; the attribution is the figcaption, without the dash.)

Closing card:
- eyebrow: Next class
- h2: Your dog is welcome on the mat.
- paragraph: Look at the week, pick a session, and bring a calm dog. Or bring a dog that is not calm. We have mats for
  both.
- button: "Try the demo" (primary, large, `/sign-in`)

## Classes

- eyebrow: Classes
- h1: Four classes, one pace
- lead: Every class is small and slow. Pick the one that suits your dog. If unsure, write to us.

Each class: h2 is the class name, then the blurb, then the facts list with the terms "For", "Duration", "Capacity" and
"Owner" (values from `lib/studio/class-facts.ts`), then the badges.

## Instructors

- eyebrow: Instructors
- h1: Four people, very calm
- lead: Each instructor is trained in yoga, canine handling or both. None of them hurry.

## FAQ

- eyebrow: FAQ
- h1: Questions, answered plainly

Questions, in this order (`id`, question, answer):

1. `poses`: Will my dog actually do the poses? — Some will. Most will not. Both are acceptable. A dog that lies down
   during Downward Dog has chosen a different pose, and we respect it.
2. `experience`: Does my dog need any experience? — No. Your dog needs to be able to be in a room. Everything after
   that is optional.
3. `bring`: What should we bring? — A water bowl if your dog prefers its own, and a blanket if it likes a familiar
   smell. Mats are provided. For Doga, bring your own mat or borrow one of ours.
4. `treats`: Are treats allowed? — Not during the poses. There is a small supply by the door for afterwards.
5. `nervous`: My dog is nervous around other dogs. Can we still come? — Yes. The Anxious Dog Calm Class is built for
   this. Mats are spaced well apart and your dog may leave the mat at any time. Write to us first and we will suggest a
   session.
6. `vaccinations`: Which vaccinations are needed? — Adult dogs need up-to-date vaccinations and flea and worm
   treatment. Puppies may join after their second vaccination.
7. `real-studio`: Is Nama-Stay a real studio? — No. It is a fictional demo made for a portfolio. The classes, people
   and dogs are invented, and nothing you do here is real. [Read the demo notice](/demo-notice).

Left out on purpose: "Can I cancel a booking?" (class-booking adds it) and the "Another question?" contact card
(contact-form adds it).

## Demo notice and privacy

- eyebrow: Demo notice and privacy
- h1: This is a fictional demo

Lead paragraph: Nama-Stay is not a real business. It is a portfolio project showing how a small booking site can be
designed and built.

h2 "What is stored", list:
- Your demo's two logins, a dog owner and a studio admin. They share one password, which is stored only as a bcrypt
  hash. The password itself is shown to you once, when the demo is created.
- A keyed hash of the IP address that created the demo, never the address itself. It limits how many demos one
  visitor can create.
- Short-lived sign-in throttle records (the email typed and the same kind of IP hash), kept for about 15 minutes to
  slow down repeated failed sign-ins.
- The sandbox data you create while you look around your demo studio.
- All of a demo's data is deleted 24 hours after the demo is created.

Paragraph after the list: Please do not enter real personal details.

h2 "What is not stored", list:
- No tracking, analytics or advertising cookies. The only cookies are the ones signing in needs.
- No real emails are sent.
- No photos are uploaded.

h2 "Source code" (only when configured): The full source is public. [View the source code](SOURCE_CODE_URL).

h2 "Start again": A demo deletes itself 24 hours after it is created. To start fresh sooner, sign out and create a new
demo from [Sign in](/sign-in).

## Accessibility statement

- eyebrow: Accessibility
- h1: Accessibility statement

Lead paragraph: Nama-Stay aims to be usable by everyone: with a keyboard, a screen reader, a phone or a large text
size.

h2 "The standard": We aim to meet the Web Content Accessibility Guidelines (WCAG) 2.2 at level AA.

h2 "How it is tested", list:
- Automated axe checks on every public page, at a desktop width and a 375-pixel phone width, signed out and signed in
  as each role. They run before every change is merged, and any problem they find stops the change.
- A manual keyboard pass: every link and control can be reached and used with the keyboard, and focus is always
  visible.

h2 "Known limitations": None are known at the moment. If you find one, please tell us.

h2 "Report a problem":
- with the source URL set: Open an issue on the [source code repository](SOURCE_CODE_URL/issues).
- without it: Use the contact details on [kitmakesthings.com](https://kitmakesthings.com).

## 404

- big code: 404 (decorative, `aria-hidden`)
- h1: This page is not on the mat.
- lead: The address may be wrong, or the page may have moved. Nothing is broken on your side.
- buttons: "Go to the home page" (primary, `/`), "See the classes" (secondary, `/classes`)

## Error (route error and global error)

- big code: 500 (decorative, `aria-hidden`)
- h1: Something went wrong on our side.
- lead: The page could not be loaded. Nothing you did caused this. Try again in a moment.
- buttons: "Try again" (primary button, calls `retry`), "Go to the home page" (secondary link, `/`)
