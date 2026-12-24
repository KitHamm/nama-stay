# Class waitlist

## Purpose
Kit's idea (feature list, v1 `waitlist`): full sessions offer a waitlist; a freed spot notifies the next owner via the
demo inbox.

## Users and access

## Scope
### In
- The admin can cancel a booking from the admin session page (a new action), as a studio would when an owner phones.
  This is what lets a visitor see a full session free up.
- **Timetable:** a full session's button is "Join waitlist" and opens its booking page.
- **Booking page:** a full session shows the dog checklist for joining the waitlist. When a spot is held for the owner,
  it shows the hold with Book and Decline.
- **My bookings:** a Waitlist table with each waiting dog's place in line or hold deadline, and Leave.
### Out
- A separate waitlist page or nav link.

## User journeys

## Rules and edge cases
- **What frees a spot:** the admin cancelling a booking, the admin raising a class type's capacity, an owner cancelling
  a booking, and removing a dog that is booked. All four trigger the waitlist in the same way.
- **Held, then passed on:** a freed spot is held for the next in line for 2 hours, or until the
  session starts if that is sooner. The email links to a page where
  the owner claims it; nobody is booked without agreeing. A held spot counts as taken everywhere (timetable, booking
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
- **Claiming:** the owner's held dogs show as ticked checkboxes with one Book button. The ticked dogs become one booking
  with one confirmation email. An unticked dog keeps its hold until the deadline. Decline gives up all the owner's holds
  in that session at once.
- **Mixed states:** the held-spot form comes first on the booking page. Below it the owner's other dogs get the usual
  form: booking if spots are on sale, joining the waitlist if not.
- **Admin edits:** a session with any waiting or held dog counts as booked: slot edits and removals keep it with its old
  details, and a class type's duration change skips it. A capacity can't go below booked plus held dogs in any upcoming
  session. Edits take the same session locks, so they can't interleave with an offer or a claim.
- **Removing a dog** deletes its waitlist places, and a spot held for it passes to the next in line at once.
- **When the session starts** its waitlist and holds are over: nothing can be joined, claimed or offered, and they stop
  showing.

## Data

## Security and privacy

## UI and content

## Design
Screens: None yet confirmed. The extracted design has no waitlist state; its full states are the disabled Full button on
the timetable card and "This session is full." on the booking page.

## Done when

## Open questions
- What does the cancellation email say when the studio, not the owner, cancelled?
- What does the admin see of the waitlist?
- What do the emails say?
- What do signed-out visitors see on a full session?
- Limits on waitlist size and join/leave loops.
