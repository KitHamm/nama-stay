# Class waitlist

## Purpose
Kit's idea (feature list, v1 `waitlist`): full sessions offer a waitlist; a freed spot notifies the next owner via the
demo inbox.

## Users and access

## Scope
### In
- The admin can cancel a booking from the admin session page (a new action), as a studio would when an owner phones.
  This is what lets a visitor see a full session free up.
### Out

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

## Data

## Security and privacy

## UI and content

## Design
Screens: None yet confirmed. The extracted design has no waitlist state; its full states are the disabled Full button on
the timetable card and "This session is full." on the booking page.

## Done when

## Open questions
- Can the admin cancel the visitor's own bookings as well as the regulars', and is the owner emailed?
- How close to the start can a hold be made?
- When several spots free up at once for the same owner, is that one email or several?
- Can an owner with some spots left but too few for their dogs join the waitlist?
- Where does the owner see and leave the waitlist, and what does the admin see?
- What happens to entries when the dog is removed, the session is edited, removed or starts, or the dog gets booked?
- Which emails are sent, and what do they say?
- What do signed-out visitors see on a full session?
- Limits on waitlist size and join/leave loops.
