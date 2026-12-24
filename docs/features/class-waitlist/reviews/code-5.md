Reviewer: code
Reviewed commit: 69ba6f3668934b566e3d04439a90b6e2022c1831
Scope: re-review since f7560f748d10faed170b01882cb36e2fd7556a37
Blocking: 1
Advisory: 0

# Code quality review: class waitlist, round 5

## Summary

I reviewed the changes for requests 17 to 20 in `app/book/[id]/page.tsx`, `BookingPanel.tsx` and `HeldSpotPanel.tsx`, their tests, and the ordering change in `__tests__/integration/app/actions/contact.test.ts`. The application code does what was asked and I found no bugs in it. The one blocking finding is procedural: the contact test, which is outside this feature, was changed without `plan.md` or `feedback.md` calling for it. The change itself is sound and should be recorded, not reverted.

## Previous findings

No blocking findings in round 4.

## Resolved advisories

- A stale claim error hides a later decline failure
- The expiry job judges every session at the run's start time
- `removeDog` carries a retry outcome that can't reach it
- The held-spot filter is written out in four places
- `claimSpots` repeats `bookSession`'s booking write and confirmation
- Two race cases in the plan have no test
- The reworded `aria-disabled` comments say the same thing twice
- The other-dogs heading has no space below it

## Findings

### [BLOCKING] An existing contact test changed without the plan asking for it

**File:** `__tests__/integration/app/actions/contact.test.ts:L37-L39`
**Reason:** Review rule: any change to an existing test that `plan.md` or a `feedback.md` request does not call for is blocking.

Commit `047ec25` changes the file's `inbox()` helper from `orderBy: { sentAt: "asc" }` to `[{ sentAt: "asc" }, { id: "asc" }]`. The test belongs to the contact form, and neither the existing-tests table in `plan.md` nor `feedback.md` mentions it. `log.md` records why (a `test dispute` at 19:21, ruled "fixed" at 19:23): two sends can share a `sentAt` millisecond, which left their order undefined.

I do not see a weakened check. No assertion changed, and the tie-break only settles an order that was undefined before. Nothing is wrong at runtime. What is missing is the plan's record of the change.

**Suggested fix:** keep the code as it is, and add the change to the existing-tests table in `plan.md` (or have Kit accept it).

```md
| `__tests__/integration/app/actions/contact.test.ts`, `inbox()` helper | none (gate flake, test dispute) | Order by `sentAt` then `id`: two sends can share a millisecond. No assertion changes |
```

## Against the description

- Admin can cancel a booking from the admin session page (new action), whole, upcoming only: met.
- Timetable button: "Join waitlist", "On waitlist" or "Claim spot", all opening the booking page: met.
- Signed-out visitor sees "Join waitlist" and returns to the same session after sign-in; admin sees the plain button and the owner-page notice: met.
- Booking page: join checklist when full, disabled dogs say why, other sessions still listed: met.
- Booking page: held dogs first with deadline, Claim spot and Decline; other dogs' booking or joining form below: met.
- Joining flash, My bookings Waitlist table with place or deadline, Leave and Claim spot, between Upcoming and Past only with rows: met.
- Admin cancel messages, confirm dialog naming the owner and every dog, Held figure and read-only Waitlist table: met.
- Refusals and failures listed under "When something goes wrong": met.
- All four ways of freeing a spot offer it to the line: met.
- Two-hour hold, or until the session starts; held spots count as taken: met.
- Only the owner login waits; each dog takes its own place in list order; once per session: met.
- Lapsed holds can't be claimed; session writes end them first; the 5-minute job ends them and moves the spot on: met.
- Job route with bearer secret, localhost-only, bounded batch; cron line in the deployment docs: met.
- Joining only when full and not started: met.
- Emails (spot held, hold lapsed, cancelled by the studio, confirmation on claim), sent after the commit: met.
- Claim books the ticked dogs as one booking, unticked dogs keep their hold, Decline gives up all holds after asking: met.
- Admin edits keep a session with a waitlist, capacity can't go below booked plus held, edits take the session locks: met.
- Raising capacity offers each session's line its own spots; removing a dog passes on its hold; started sessions show nothing: met.
- Lock order on owner cancel and dog removal; double submits do nothing the second time: met.
- Deadlines in Europe/London with the day added when not today: met.
- Data model, unique on session and dog, no history, no backfill: met.
- DAL-gated reads and writes scoped to the demo and owner; ids only in logs: met.
- Existing UI kit, screen-reader context on repeated buttons, errors take focus, forms work without JS (Decline needs it, as the plan records): met.
- FAQ entry and the Waitlist section in `docs/data-model.md`: met.
- "Done when" items covered by integration and accessibility tests: met.
- Requests 1 to 16: met (checked in round 4, and this diff does not undo them).
- Request 17 (wrapper `grid gap-5 empty:hidden`, both `mt-5` classes dropped, wrapper kept in place): met.
- Request 18 (no "There are no spots left" body with a hold, with a test): met.
- Request 19 ("Claim spot" and "Claiming…" on the held panel, with tests): met.
- Request 20 (space below "Your other dogs"): met.

## Working well

- The new pending-state test in `HeldSpotPanel.test.tsx` holds the action open, so "Claiming…" is really observed and the label is checked again after the answer.
- The absence check on the claim button was renamed with the others, so it can still fail.
