# Class booking

## Purpose
An owner books a session for one or more of their dogs, with capacity enforcement and double-booking protection, and
sees and cancels their bookings on My bookings (feature list: `class-booking`). It also creates the studio regulars
and their bookings from the template's fill plan, so the timetable shows real almost-full and full sessions.

## Users and access
- Dog owner (OWNER login): books and cancels for their own dogs only, in their own demo session.
- Signed-out visitor: sees Book on the timetable; it leads to /sign-in with a return path and, once signed in as the
  owner, lands on the booking page for the same session in their new demo.
- Admin: opening the booking page or My bookings shows the owner-page notice, as /dogs does. No booking actions. The
  admin nav is unchanged.

## Scope
### In
- Book and Full buttons on timetable session cards.
- A Book a session page.
- My bookings on /account (upcoming with Cancel, past), replacing the current "Your account" content.
- Cancelling a booking, with a confirm dialog.
- The Booking model, the regulars' dogs and fill-plan bookings created with each new demo, and the same fill computed
  for the signed-out timetable.
- Removing a dog (dog-profiles) now drops it from its upcoming bookings and soft-deletes it when past bookings
  reference it.
### Out
- Sending confirmation and cancellation emails (demo-inbox; the copy already mentions the demo inbox), admin views of
  bookings and attendance (admin-timetable), waitlist (v1), payments (v2), counting the owner as a spot in Doga (v2).
- A booking rate limit (see Security).

## User journeys
Owner:
1. On the timetable, an open session's card has "Book"; a full one has a disabled "Full" button.
2. Book opens "Book a session": breadcrumb "Back to timetable", a summary card (class, When, With, Capacity "N dogs,
   M spots left", or "pairs" for Doga) and the form "Which dogs are coming?" listing their live dogs as checkboxes with
   avatar, name, breed and age. Dogs already booked into this session are disabled with "Already booked in this
   session". Doga adds the info alert "You join in."
3. As they tick dogs (with JS) the hint updates ("2 spots of 3 will be used. 1 left after your booking."); ticking
   more than fit shows the warning "Not enough spots for N dogs." with "See other sessions".
4. "Confirm booking" books them and goes to My bookings with the flash "Booking confirmed." / "Biscuit and Juniper
   are booked into Doga on Sunday at 10:00. A confirmation is in the demo inbox." "Cancel" returns to the timetable.
5. My bookings (/account): eyebrow "Signed in as <name>", title "My bookings", buttons "Book a session" (timetable) and
   "My dogs". Upcoming table (class with "Owner joins" badge for Doga, When, Dogs with avatars, With, Cancel), then a
   Past table (most recent first) with Status "In progress" or "Finished". The 24-hour demo note stays below.
6. Cancel opens "Cancel this booking?" / "<Class>, <day> at <time>, for <dogs>. The place(s) will be released. This
   cannot be undone, but you can book again if spots remain." with "Cancel booking" (danger) and "Keep booking". On
   confirm: flash "Booking cancelled." / "<Class>, <day> at <time>. A confirmation is in the demo inbox."

Signed-out visitor: Book goes to /sign-in with a return path; after starting a demo and signing in as the owner they
land on the same session's booking page in their own demo. Signed in as the admin, the return lands on the owner-page
notice.

When something goes wrong:
- No dogs selected: "Choose at least one dog." / "Select the dogs who are coming to this session."
- Too many dogs for the spots (including someone else booking first): "We cannot book N dogs." / "There are only M
  spots left. Remove K dogs from your selection or choose another session." Selection kept.
- A selected dog was booked in another tab, or removed: the page re-renders with current state and an error "Some of
  these dogs can no longer be booked into this session." Nothing is booked.
- Session full: the error alert "This session is full." / "There are no spots left. Another time may suit you." and,
  if any, "Other <Class> sessions": up to 3 sessions of the same class in the next 7 days with spots, each with Book.
- Session already started (on open or on submit): info alert "This session has already started." / "Choose a later
  session from the timetable." with "View timetable". Cancelling a started booking gets the same message.
- No live dogs: empty state "Add a dog first" / "You need at least one dog on your account to make a booking." with
  "Add a dog".
- Unknown session id, or another demo's: 404.
- Booking already cancelled in another tab: flash-free return to My bookings with the info "This booking was already
  cancelled."
- My bookings can't load: error alert "We could not load your bookings." / "Nothing has been changed. Check your
  connection and try again." with "Try again".
- Demo expired mid-form, or any other failure: the same messages as the dog forms ("We could not save your booking. Try
  again in a moment."), selection kept.
- My bookings empty: "No upcoming bookings" / "When you book a session it will appear here. The timetable shows the
  next seven days." with "View timetable". The Past table only shows if it has rows.

## Rules and edge cases
- **Links:** signed in, Book links to the session by id. Signed out, Book links by slot slug and start instant
  (`?slot=tue-senior&at=<ISO>`), because template sessions have no database id; after sign-in the page resolves that
  pair (unique per demo) to the visitor's own session. An unknown or malformed pair is a 404; a past one shows the
  started state.
- **Cutoff:** booking and cancelling are allowed until the session starts. After that the booking is Past.
- **One booking, many dogs:** a booking is for one or more of the owner's live dogs. A dog can be in a session only
  once across all bookings. An owner can book more dogs into a session they already booked, as a second booking.
- **Cancel is whole:** cancelling releases every dog on that booking. To drop one dog, cancel and rebook.
- **Capacity:** the booking transaction locks the session row, counts booked dogs (regulars' included), and inserts
  only if all selected dogs fit; otherwise nothing is booked. The (session, dog) unique constraint is the second guard.
  A double-click therefore books once and the second submit hits "already booked".
- **Spots left** everywhere (timetable, booking page, alternatives) is capacity minus booked dogs, from the same
  count. Badges keep the timetable's thresholds ("Only N left" at 2 or fewer, "Full" at 0).
- **Past status:** "In progress" from start to end, then "Finished". No Attended badge (admin-timetable's).
- **Removing a dog:** in the same transaction, its rows on upcoming bookings are deleted and any booking left with no
  dogs is deleted. If past bookings still reference it, it is soft-deleted (`removedAt`) and past rows keep showing its
  name and avatar; otherwise it is deleted outright.
- Selected dog ids are re-checked on the server: each must be the owner's live dog in the same demo session.

## Data
- `Booking`: demo session (required, cascade, indexed), class session, owner login (null for a regular's booking),
  created time; one `BookingDog` row per dog, unique on (session, dog).
- Cancelling deletes the booking and its dog rows. No cancelled history; book/cancel loops can't grow the table.
- **Regulars and fill plan:** demo creation (same transaction) creates each template regular's dog (`ownerName`, no
  login) and books regulars into every session of each slot until spots left equals the slot's `targetSpotsLeft`.
  The signed-out timetable computes the same spots left from the plan in code, with no database read.
- Existing demos (created before this ships) get no regulars; they expire within 24 hours.
- `docs/data-model.md` gains a Bookings section.

## Security and privacy
- Every read and write goes through the DAL (`requireOwner` for actions, the owner-page gate for pages), filtered by
  `session.user.demoSessionId` and the owner's id. Another demo's or owner's session, booking or dog id behaves as
  missing (404 or "no longer"), so ids can't be probed.
- Session and dog ids from the form are never trusted: ownership, liveness, start time and capacity are re-checked in
  the write.
- The slot/at return params are validated (known slot slug, valid ISO instant) and only resolve within the visitor's
  own demo; the sign-in return path stays restricted to same-site paths as now.
- No extra rate limit: rows are bounded by 10 dogs × the demo's sessions, cancel deletes rows, writes are owner-only,
  and demo creation is capped (200 live, 5 per hour per IP).
- Logged: errors only, no dog or owner names. Regulars are fictional.

## UI and content
- Copy as in the journeys above, from the design. Copy is written for the finished studio (it mentions the demo inbox
  before demo-inbox ships).
- Card buttons: "Book" (link) and "Full" (disabled, `aria-disabled`), each with screen-reader context "<Class>,
  <day> at <time>".
- The dog checklist is a fieldset with legend, described by the live hint (polite live region). Without JS: the
  static "N spots left. Choose the dogs who are coming." hint and server errors on submit.
- Errors focus the alert, as the dog forms do; flashes use the layout's live region.
- Cancel dialog behaves as the remove-dog dialog (focus in and back, Escape keeps the booking). Each Cancel button
  has screen-reader context.
- Tables stack on narrow screens as in the design (`data-label` cells).
- Built from the existing UI kit (PageHeader, Card, AlertBanner, EmptyState, Button, dialog, DogAvatar).

## Design
Screens: docs/design/nama-stay/01-nama-stay-sit-stay-stretch.html (#/book/[id] with its exceed, full and started
states; #/account My bookings with upcoming, past, empty, error and flash; the cancel-booking dialog; Book and Full
buttons on timetable session cards)
Differs from the design:
- Past status is "In progress" / "Finished", not "Attended".
- Signed-out Book links by slot and start, not session id.
- An extra error for dogs that became unbookable in another tab, and "already cancelled".
- The design fakes everything in sessionStorage and sends fake emails; here writes are real and no email is sent.
- The live hint is an enhancement; the form works without JS.

## Done when
- A fresh demo's timetable shows the fill plan (e.g. Thursday Puppy Flow "Only 1 left", full sessions "Full"), and
  signed out the timetable shows the same numbers.
- Kit can book Biscuit and Juniper into a session, see the flash and both on My bookings, see spots drop on the
  timetable, cancel through the dialog and see spots return.
- Booking 2 dogs into a session with 1 spot shows the error and books nothing; a full session shows the alternatives.
- Two parallel bookings for the last spot end with exactly one booked (integration test).
- Signed out, Book → sign-in → new demo → owner lands on the same session's booking page.
- Removing a booked dog drops it from upcoming bookings; a booking left empty disappears.
- Another demo's session or booking id is a 404; the admin sees the owner-page notice.
- Unit, integration and a11y tests pass in the gate.

## Open questions
- None.
