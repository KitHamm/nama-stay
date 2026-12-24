# Class waitlist

## Purpose
Kit's idea (feature list, v1 `waitlist`): full sessions offer a waitlist; a freed spot notifies the next owner via the
demo inbox.

## Users and access
- **Owner** (OWNER login): joins, leaves, claims and declines for their own live dogs only, in their own demo session.
- **Signed-out visitor:** sees "Join waitlist" on full sessions. It works as Book does: sign-in with a return path, then
  the same session's booking page in their new demo.
- **Admin** (ADMIN login): sees a session's waitlist and cancels bookings, in their own demo session. Opening a booking
  page still shows the owner-page notice, and the timetable button is the plain "Join waitlist".

## Scope
### In
- The admin can cancel a booking from the admin session page (a new action), as a studio would when an owner phones.
  This is what lets a visitor see a full session free up.
- **Timetable:** a full session's button is "Join waitlist", or "On waitlist" when one of the owner's dogs is waiting there.
  Any session where a spot is held for them says "Claim spot". All open the booking page.
- **Booking page:** a full session shows the dog checklist for joining the waitlist. When a spot is held for the owner,
  it shows the hold with Claim spot and Decline.
- **My bookings:** a Waitlist table with each waiting dog's place in line or hold deadline, and Leave.
- **Admin session page:** a read-only Waitlist table under the attendees (place, owner, dog, "Waiting" or "Held until
  16:30") and a Held count beside Capacity, Booked and Present.
- **Emails:** spot held, hold lapsed, and booking cancelled by the studio.
- **The 5-minute job** and its cron line in the deployment docs.
- An FAQ entry on full classes, and a Waitlist section in `docs/data-model.md`.
### Out
- Any waitlist count on the admin week view, and admin changes to the waitlist itself.
- A separate waitlist page or nav link.
- Automatic booking from the waitlist, any choice of hold length, and waitlisted regulars.
- Admin cancelling a whole session (v1 admin-cancel-session), and admin booking dogs in.

## User journeys
**Owner joins.**
1. A full session's timetable card has "Join waitlist". It opens the session's booking page.
2. The page says the session is full, then "Which dogs should wait?" with their live dogs as checkboxes. Dogs already
   booked or already waiting are disabled and say so. "Join waitlist" adds the ticked dogs. Other sessions of the same
   class with spots are still listed below, as today.
3. They land on My bookings with the flash "Biscuit is on the waitlist." and a Waitlist table: class, when, dog, status
   ("Number 1 in line"), Leave. The timetable card now says "On waitlist".

**Admin frees a spot.**
1. On an upcoming session's page, each attendee row has "Cancel booking". The confirm dialog names the owner and every dog
   on that booking.
2. The page returns with "Booking cancelled." and, if someone was waiting, "A spot is held for Biscuit until 16:30."
   Booked drops by one, Held rises by one, and the Waitlist table shows the hold.

**Owner claims.**
1. The inbox has "A spot is held for Biscuit: ...", with the deadline and a link to the booking page. The timetable card
   says "Claim spot" and My bookings shows "Held until 16:30" with "Claim spot".
2. The booking page shows the held dogs ticked, the deadline, Claim spot and Decline. Claim spot goes to My
   bookings with the usual "Booking confirmed." flash and email.
3. Decline asks first, then returns to My bookings with "You have given up the spot."

**Nobody claims.** Within 5 minutes of the deadline the hold ends, the owner gets the lapsed email, and the spot goes to
the next dog in line or back on sale.

**When something goes wrong:**
- No dog ticked: the existing "Choose at least one dog."
- A spot opened before they pressed Join: nothing is joined and the page re-renders with the normal booking form and
  "A spot is available. You can book now."
- Claim spot pressed after the deadline: "This hold has ended." Nothing is booked, and the page shows the session's current
  state.
- A ticked dog was removed, booked, joined or declined in another tab: the existing "no longer" style of error, nothing
  is changed, and the page shows the current state.
- Leave or Decline on something already gone: "This was already removed from the waitlist."
- Admin cancels a booking that is already gone, or once the session has started: a message says so and nothing changes.
- Session started: the existing started state. No live dogs: the existing "Add a dog first".
- Any other failure: "We could not ... Try again in a moment.", with the selection kept.

## Rules and edge cases
- **What frees a spot:** the admin cancelling a booking, the admin raising a class type's capacity, an owner cancelling
  a booking, and removing a dog that is booked. All four trigger the waitlist in the same way.
- **Held, then passed on:** a freed spot is held for the next in line for 2 hours, or until the
  session starts if that is sooner. The email links to the booking page, where the owner claims it; nobody is booked without agreeing. A held spot counts as taken everywhere (timetable, booking
  page, capacity checks). If it isn't claimed in time, it goes to the next in line, or back on general sale if nobody is
  waiting.
- **Who is in line:** only the visitor's owner login. Regulars never wait, because they could never claim a spot, so
  every waitlist starts empty. Ordering is still first come, first served.
- **Each dog waits on its own:** joining with two dogs takes two places in line, in the order the dogs are listed. One
  freed spot is held for the first dog and the other keeps waiting. An offer can be declined, which passes the spot on
  at once. A dog can be on a session's waitlist only once.
- **Lapsed holds:** a hold can't be claimed after its 2 hours. A job every 5 minutes ends lapsed holds and offers each
  spot to the next dog in line, or puts it back on sale. Until that runs the spot still counts as taken, so it can't be
  sold past the line. Any write that touches the session (booking, cancelling, claiming, declining) ends its lapsed
  holds first, so it never acts on stale state.
- The job is a second maintenance route with the same bearer secret and localhost-only rule as the purge, called by the
  droplet's cron.
- **Joining:** only when the session has no spots on sale (held spots count as taken) and hasn't started. An owner whose
  dogs don't all fit books the ones that do, which fills the session, and can then put the rest on the waitlist. So a
  session never has dogs waiting without an offer while spots are on sale.
- **Admin cancelling:** any upcoming booking in the demo, a regular's or the visitor's own, always whole (every dog on
  it). Refused once the session has started. The confirm dialog names the owner and the dogs. If the booking was the
  visitor's, their inbox gets a cancellation email; regulars have no login, so nothing is sent for theirs.
- **Emails:** an offer email when spots are held (one per owner per event, naming every dog and the deadline) and an
  email when a hold lapses unclaimed. Claiming sends the existing booking confirmation. Joining, leaving and declining
  send nothing. All are sent after the write commits, best effort, as booking emails are.
- **After a lapsed or declined hold** the dog leaves the waitlist. The owner can join again if the session is still
  full, at the back of the line.
- **Claiming:** the owner's held dogs show as ticked checkboxes with one Claim spot button. The ticked dogs become one booking
  with one confirmation email. An unticked dog keeps its hold until the deadline. Decline gives up all the owner's holds
  in that session at once.
- **Mixed states:** the held-spot form comes first on the booking page. Below it the owner's other dogs get the usual
  form: booking if spots are on sale, joining the waitlist if not.
- **Admin edits:** a session with any waiting or held dog counts as booked: slot edits and removals keep it with its old
  details, and a class type's duration change skips it. A capacity can't go below booked plus held dogs in any upcoming
  session. Edits take the same session locks, so they can't interleave with an offer or a claim.
- **Several sessions at once:** raising a capacity can free spots in many sessions. Each session's line is offered its own
  spots, with one email per owner per session. Spots left over after the line go on sale.
- **Removing a dog** deletes its waitlist places, and a spot held for it passes to the next in line at once.
- **When the session starts** its waitlist and holds are over: nothing can be joined, claimed or offered, and they stop
  showing.
- **Races:** every join, leave, claim, decline, offer, lapse and cancellation runs in a transaction that locks the session
  row first, as booking does. Owner cancelling and dog removal don't lock sessions today and must, in the same order
  (sessions by id, then dogs), so they can't deadlock with booking.
- **Double submissions:** joining or claiming twice does nothing the second time, because a dog has at most one waitlist
  place and one booked place per session.
- **Limits:** a place is one row per dog per session, so an owner's 10-dog cap bounds the table. No separate cap.
- **Deadlines** are Europe/London: "until 16:30", with the day added when it isn't today.

## Data
- **New waitlist entry**, one per waiting dog: demo session (required, cascade, indexed), class session, owner login, dog,
  when it joined, and the hold deadline (null while waiting). Unique on session and dog. A held spot is an entry with a
  deadline.
- Entries are deleted when claimed, declined, left or lapsed, and when the dog is removed. No history is kept.
- Spots left everywhere becomes capacity minus booked dogs minus held spots.
- Admin cancelling deletes the booking and its dog rows, as owner cancelling does.
- Existing demos need no backfill: they start with empty waitlists. The template and the signed-out timetable don't change.
- Started sessions' entries are ignored and go with the demo's purge.

## Security and privacy
- Every read and write goes through the DAL: owner actions need the OWNER login, the admin cancel needs the ADMIN login.
  All are filtered by the session's `demoSessionId`, and owner ones by the owner's id. Another demo's or owner's id
  behaves as missing.
- Nothing from the form is trusted: dog ownership, holds, deadlines and the session's state are re-checked in the write.
- Email links hold no token: claiming needs the owner's sign-in.
- The job's route needs the bearer secret, is refused by nginx from outside localhost, skips expired demos, and handles a
  bounded batch per run.
- No rate limit: entries are bounded by dogs and sessions, joining and leaving send no email, and the inbox cap bounds
  the rest.
- No new personal data. Logs hold ids only, never dog or owner names. Everything goes with the demo.

## UI and content
- Existing UI kit only: the booking form's dog checkboxes, DataTable, ConfirmDialog, AlertBanner, Badge and flashes. Every
  repeated button has screen-reader context ("Leave the waitlist: Biscuit, Doga, Sun 20 Dec at 10:00"). Errors take
  focus. Status is text, never colour alone. The forms work without JS.
- Clear, plain wording in forms, errors and emails, as elsewhere.
- **Spot held** email. Subject: "A spot is held for <dogs>: <Class>, <day> at <time>". Body: "Hello," / "A spot has opened
  in <Class> with <Instructor> on <long date>, <start> to <end>. It is held for <dogs> until <deadline>." / "Book or
  decline it here: <URL>" / "If you do nothing, it passes to the next dog in line." ("Spots have", "They are", "them" and
  "they pass" for more than one dog.)
- **Hold lapsed** email. Subject: "Hold ended: <Class>, <day> at <time>". Body: "Hello," / "The spot held for <dogs> was not
  claimed by <deadline>, so it has been released." / "You can join the waitlist again if the session is still full."
- **Cancelled by the studio** email. The cancellation email's subject, then "Hello," / "The studio has cancelled your
  booking for <dogs> in <Class> on <long date> at <time>." / "You are welcome to book another session at any time."
- **FAQ:** "What if a class is full?" / "Join the waitlist. If a spot opens we hold it for your dog for two hours and write
  to you in the demo inbox. Your dog need not do anything."
- My bookings shows the Waitlist table between Upcoming and Past, only when it has rows.

## Design
Screens: None (follows the booking page, My bookings, the timetable session card and the admin session page)
Differs from the design: the disabled "Full" button becomes "Join waitlist", "On waitlist" or "Claim spot".

## Done when
- In a fresh demo, Kit joins the waitlist for a Wednesday Anxious Dog Calm session with Biscuit, switches to admin, cancels
  a regular's booking there, switches back, and finds the email, "Claim spot" on the timetable and the hold on My
  bookings. Claim spot confirms it.
- With both dogs waiting and one spot freed, only the first is offered it. Declining offers it to the second.
- While a spot is held, the timetable says "Full" and nobody can book it.
- A hold past its deadline can't be claimed. Running the job ends it, sends the lapsed email, and moves the spot on.
- Raising a class's capacity, cancelling an owner's booking and removing a booked dog each trigger an offer.
- Two parallel claims, or a claim racing the job, never overfill a session (integration tests).
- Editing a slot keeps a session with a waitlist, and a capacity below booked plus held is refused.
- Another demo's ids behave as missing, and owners can't cancel through the admin action (integration tests).
- All the gate's checks pass.

## Open questions
- None.
