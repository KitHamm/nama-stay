# Demo inbox

## Purpose
An email interface with a demo-inbox implementation (feature list: `demo-inbox`). Booking confirmation and
cancellation emails are "sent" through a small mailer interface; the demo implementation saves them, and an in-app
inbox page shows the emails that would have been sent. A real provider later is a one-file swap
(`real-email-provider`, v2). The contact form (`contact-form`) will write to the same inbox.

## Users and access
- One shared inbox per demo session: both its owner and admin logins see every message in it, because it shows
  "what the system would have sent" and one visitor plays both roles. Nothing crosses demo sessions.
- Signed-out visitors opening /inbox or a message go to /sign-in with a return path (as the other signed-in pages do).
- Only the booking actions send mail in this feature. Nobody can compose, edit or delete a message.

## Scope
### In
- A mailer interface (send one message) and its demo implementation, which saves the message to the demo session.
- Booking confirmation email after a successful booking; cancellation email after a successful cancellation.
- Inbox page (/inbox): list, empty and error states, "New" badge for unread.
- Message page (/inbox/[id]): the full email; opening it marks it read.
- "Inbox" link in the owner nav (before "My account") and the admin nav (after "Studio admin"), via
  `lib/site/navigation.ts`.
- The 100-message cap per demo.
- `docs/data-model.md` gains a Demo inbox section.
### Out
- The contact form and its messages (`contact-form`); the interface must accept a message addressed to the studio so
  it can plug in, but nothing here sends one.
- A real provider (`real-email-provider`, v2), HTML email, attachments.
- An unread count in the nav, deleting or archiving messages, search, pagination (the cap keeps the list short).
- Waitlist and admin-cancel notifications (their own v1 features).

## User journeys
Owner:
1. Books a session; the existing flash says "A confirmation is in the demo inbox."
2. Opens Inbox from the nav: the info alert "Nothing here was really emailed." / "This inbox shows the messages the
   real system would have sent.", then the list, newest first. Each row: subject with a "New" badge if unread, the
   sent date and time, and a one-line preview "To <recipient name>. <first body line after the greeting>".
3. Opens a message: breadcrumb "Back to inbox", info alert "Demo only. This was not sent.", then the email: subject
   as the heading, From, To, Date, the body paragraphs and the sign-off. It is now read; back on the list the badge is
   gone.
4. Cancels a booking; a cancellation email appears at the top of the inbox.

Admin: opens Inbox from the admin nav and sees the same list and messages.

When something goes wrong:
- No messages: empty state "No messages yet" / "Booking confirmations, cancellations and contact form messages will
  appear here." with "View timetable".
- Inbox can't load: error alert "We could not load this page." with "Try again"; on a message page also "Back to inbox".
- Unknown message id, or another demo's: 404.
- Marking read fails: nothing shown; the message stays "New" and is marked next time it's opened.
- Sending fails after a booking or cancellation: see Rules; the visitor sees the normal flash and no email.

## Rules and edge cases
- **Send after commit, best effort:** booking and cancelling commit first, then call the mailer. If sending fails, the
  booking or cancellation still stands, the error is logged (ids only) and the flash shows as normal. This is the
  shape a real provider needs (it can't join a database transaction), so the swap stays one file.
- **Read state:** each message has a read time, shared by both logins. Opening a message marks it read through an
  explicit write after the page loads, never as a side effect of rendering, so link prefetching can't mark mail read.
  Marking an already-read message is a no-op.
- **Cap:** each send inserts the message, then deletes that demo's messages beyond the newest 100, in one
  transaction. This bounds book/cancel loops (200 live demos × 100).
- **Order:** newest first by sent time.
- **Addresses:** booking emails go to the demo's owner login as it is ("Demo dog owner <owner.<code>@nama-stay.demo>")
  from "Nama-Stay <hello@nama-stay.example>". Both domains are reserved and route nowhere.
- Dates and times in emails and the inbox are Europe/London, through `lib/dates/london-time.ts`.

## Data
- A demo email is stored rendered, as a provider would receive it: from, to, subject, plain-text body paragraphs,
  sign-off and sent time, plus its read time (null when unread). The inbox shows it as stored (escaped text, no stored
  HTML), so later class or dog edits never rewrite old emails.
- Required `demoSessionId` with cascade delete and an index, like every other visitor model: messages go when the demo
  is purged.
- Existing demos simply start with an empty inbox; nothing is backfilled for bookings made before this ships.

## Security and privacy
- Reads and the mark-read write go through the DAL, require a signed-in owner or admin, and filter by
  `session.user.demoSessionId`. Another demo's message id behaves as missing (404), so ids can't be probed. The
  mark-read write re-checks the id belongs to the caller's demo.
- Message text is rendered as escaped text only; nothing stored is treated as HTML.
- Personal data: only the generated demo login address and fictional dog/class names; deleted with the demo within 24
  hours (plus the purge). No real email is ever sent.
- Logged: errors only, with ids, never subjects, bodies, addresses or dog names.
- No rate limit needed: sends happen only from owner booking writes and the cap bounds storage.

## UI and content
- Copy as in the journeys and the email copy below, from the design.
- Booking confirmation email:
  - Subject: "Booking confirmed: <Class>, <day> at <time>"
  - "Hello,"
  - "<Dogs> is/are booked into <Class> with <Instructor> on <long date>, <start> to <end>."
  - Doga: "This is a Doga class. You join in. Bring a mat or borrow one of ours." Others: "You can wait beside the mat.
    No treats during the poses."
  - "You can cancel from My bookings until the session starts: <site URL>/account"
  - "See you on the mat."
  - Sign-off: "Nama-Stay (a fictional studio)"
- Cancellation email:
  - Subject: "Booking cancelled: <Class>, <day> at <time>"
  - "Hello,"
  - "Your booking for <dogs> in <Class> on <long date> at <time> has been cancelled."
  - "The places are available to other owners again."
  - "You are welcome to book another session at any time."
  - Sign-off: "Nama-Stay (a fictional studio)"
- The message list is a list of links (`aria-label="Messages"`); "New" is a badge with text, not colour alone.
- The message is an `article` labelled by its subject heading, which takes focus on navigation as other pages do.
- Built from the existing UI kit (PageHeader, AlertBanner, EmptyState, Badge, breadcrumb, Button).

## Design
Screens: docs/design/nama-stay/01-nama-stay-sit-stay-stretch.html (#/inbox with default, empty and error states;
#/inbox/[id] message view; "Inbox" in the owner and admin navs)
Differs from the design:
- Recipient is the real demo owner login, greeting "Hello," (the design uses "Mara Ellison" and "Hello Mara,").
- The confirmation email says cancelling is allowed until the session starts (the design says 12 hours before) and
  adds a link to My bookings.
- The design fakes the inbox in sessionStorage and pre-seeds read messages; here messages are real rows and a new demo
  starts empty.
- Owner nav keeps "My account" (no separate "My bookings" link); Inbox sits before it.
- Contact form messages are not sent by this feature.
- The info alert and the empty-state explanation show to owners only; admins see the list and the empty-state title and
  link (the design shows both to every role).

## Done when
- Kit books Biscuit into a session, opens Inbox, sees "Booking confirmed: …" marked New with the right class, time,
  instructor and dogs; opening it shows the full email and the badge is gone on return.
- Cancelling adds "Booking cancelled: …" at the top.
- Switching to the admin login shows the same inbox and read state.
- A fresh demo shows the empty state; another demo's message id is a 404; signed out, /inbox goes to sign-in.
- If the mailer throws, the booking still succeeds (unit/integration test).
- After 101 sends, only the newest 100 remain (integration test).
- Unit, integration and a11y tests pass in the gate.

## Open questions
- None.
