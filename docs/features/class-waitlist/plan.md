# Class waitlist: plan

## Approach

One new table, `WaitlistEntry`: a row is a waiting dog, and a row with a deadline is a held spot. One server function,
`settleSession`, does all the waitlist's moving parts: inside a transaction that already holds the session's row lock, it
deletes lapsed holds and offers every free spot to the next dogs in line. Every write that can free a spot, and the
5-minute job, does its own change and then calls it, so the four triggers behave the same. It returns what happened (offers
and lapses), and the caller sends those emails after the commit with the existing `sendOwnerEmail`.

Locks are always taken in this order: studio advisory lock, session rows by id, dog rows. Owner cancelling and dog removal
change to follow it. `now` is read **after** the session lock (except in the class type edit, which keeps its existing
order), so an action that waited for the lock judges deadlines at the real time.

Spots left becomes capacity minus booked dogs minus rows with a deadline. A hold past its deadline still takes its spot
until something settles the session, but it is never shown to the owner as a place and can never be claimed.

The UI extends the booking page, My bookings, the timetable card and the admin session page with existing kit components.

## Changes at a glance

- Data model: new model `WaitlistEntry`, migration `class_waitlist`
- Dependencies: none
- Routes, actions and components:
  - New route: `app/api/maintenance/expire-holds/route.ts` (POST)
  - New actions: `app/actions/waitlist.ts` (`joinWaitlist`, `claimSpots`, `declineSpots`, `leaveWaitlist`),
    `app/actions/studio/bookings.ts` (`cancelBookingAsStudio`)
  - Changed actions: `app/actions/bookings.ts`, `app/actions/dogs.ts`, `app/actions/studio/class-types.ts`,
    `app/actions/studio/slots.ts`
  - New modules: `lib/waitlist/waitlist-rules.ts`, `lib/waitlist/settle-session.ts`,
    `lib/waitlist/send-waitlist-emails.ts`, `lib/waitlist/expire-holds.ts`, `lib/email/waitlist-emails.ts`,
    `lib/bookings/session-locks.ts`, `lib/bookings/action-helpers.ts`
  - Changed modules: `lib/dal/bookings.ts`, `lib/dal/studio.ts`, `lib/dal/admin.ts`, `lib/bookings/booking-rules.ts`,
    `lib/bookings/booking-copy.ts`, `lib/bookings/flash.ts`, `lib/admin/studio-rules.ts`, `lib/content/faq.tsx`
  - New components: `app/book/_components/{ResponseAlert,StartedAlert,HeldSpotPanel}.tsx`,
    `app/account/_components/WaitlistTable.tsx`, `app/admin/sessions/[id]/_components/CancelBookingButton.tsx`
  - Changed components: `BookingPanel`, `DogCheckbox`, `SessionCard`, and the pages `app/book/[id]`, `app/account`,
    `app/timetable`, `app/admin/sessions/[id]`
  - Moved: `app/admin/classes/_components/AdminNotice.tsx` to `app/admin/_components/AdminNotice.tsx` (two routes now use
    it; no test imports it)
- Exceptions to the gate: none. No test file is deleted.

## Build order

Unit and integration tests listed under "Existing tests that change" fail from the step named there until the test writer
updates them. That is expected: don't edit them and don't work around them. Every step must still pass `npm run checks`.

### 1. Data model and migration
Files: `prisma/schema.prisma` (change), `prisma/migrations/<timestamp>_class_waitlist/migration.sql` (new, generated)

Add after `BookingDog`:

```prisma
// One dog waiting for a spot in a full session (class-waitlist), or, once holdExpiresAt is set, a freed spot held for
// that dog. A held spot counts as taken everywhere. Rows are deleted when claimed, declined, left or lapsed: there is no
// history. Only the visitor's owner login waits, never a studio regular, because a regular could never claim a spot.
model WaitlistEntry {
  id             String       @id @default(cuid())
  demoSessionId  String
  demoSession    DemoSession  @relation(fields: [demoSessionId], references: [id], onDelete: Cascade)
  // NoAction, like BookingDog: a session with a waitlist is never deleted (admin edits keep it, as a booked one).
  classSessionId String
  classSession   ClassSession @relation(fields: [classSessionId], references: [id], onDelete: NoAction)
  ownerUserId    String
  ownerUser      User         @relation(fields: [ownerUserId], references: [id], onDelete: Cascade)
  // NoAction: removing a dog deletes its entries first (app/actions/dogs.ts).
  dogId          String
  dog            Dog          @relation(fields: [dogId], references: [id], onDelete: NoAction)
  // First come, first served. Dogs that joined together share it, and then go in the order the dogs are listed.
  joinedAt       DateTime     @default(now())
  // Null while waiting. Set when a spot is held for the dog: the moment the hold ends.
  holdExpiresAt  DateTime?

  @@unique([classSessionId, dogId])
  // My bookings. Its leading column also serves as the demoSessionId index.
  @@index([demoSessionId, ownerUserId])
  @@index([ownerUserId])
  @@index([dogId])
  // The job that ends lapsed holds.
  @@index([holdExpiresAt])
}
```

Add `waitlistEntries WaitlistEntry[]` to `DemoSession`, `User`, `ClassSession` and `Dog`.

Start the databases (`docker compose --env-file .env.local up -d`), then `npx prisma migrate dev --name class_waitlist`.
The SQL must be only one `CREATE TABLE`, its indexes and its four foreign keys. Don't edit an older migration.

Done when: `npx prisma migrate status` is up to date and `npm run checks` passes.

### 2. Rules, copy and flashes
Files: `lib/waitlist/waitlist-rules.ts` (new), `lib/bookings/booking-rules.ts`, `lib/bookings/booking-copy.ts`,
`lib/bookings/flash.ts`, `lib/admin/studio-rules.ts` (change)

All pure: no Prisma, no `server-only`.

`lib/waitlist/waitlist-rules.ts`:

```ts
import { spotsLeft } from "@/lib/studio/timetable";

/** How long a freed spot is held for the next dog in line. */
export const HOLD_MS = 2 * 60 * 60 * 1000;

export const WAITLIST_JOIN_FAILED_MESSAGE = "We could not add your dogs to the waitlist. Try again in a moment.";
export const WAITLIST_LEAVE_FAILED_MESSAGE = "We could not remove your dog from the waitlist. Try again in a moment.";
export const HOLD_DECLINE_FAILED_MESSAGE = "We could not give up the spot. Try again in a moment.";

/** The line's order. Dogs that joined together share joinedAt and follow the dog lists' order (createdAt, then id). */
export const WAITLIST_ORDER: ({ joinedAt: "asc" } | { dog: { createdAt: "asc" } } | { dogId: "asc" })[] = [
	{ joinedAt: "asc" },
	{ dog: { createdAt: "asc" } },
	{ dogId: "asc" },
];

/** Two hours from now, or the session's start if that is sooner. */
export function holdDeadline(now: Date, startsAt: Date): Date {
	return new Date(Math.min(now.getTime() + HOLD_MS, startsAt.getTime()));
}

/** An owner's dog's place on a session's waitlist. */
export type OwnerPlace = { kind: "waiting" } | { kind: "held"; until: Date };

/** The place an entry gives its owner now. None once a hold is past its deadline, even before the job deletes it. */
export function ownerPlaceOf(entry: { holdExpiresAt: Date | null }, now: Date): OwnerPlace | undefined {
	if (entry.holdExpiresAt === null) return { kind: "waiting" };
	return entry.holdExpiresAt.getTime() > now.getTime() ? { kind: "held", until: entry.holdExpiresAt } : undefined;
}

/** The one state a timetable card shows for all of an owner's entries in a session: a hold wins over waiting. */
export function strongestPlace(entries: readonly { holdExpiresAt: Date | null }[], now: Date): OwnerPlace["kind"] | undefined {
	const kinds = entries.map((entry) => ownerPlaceOf(entry, now)?.kind);
	return kinds.includes("held") ? "held" : kinds.includes("waiting") ? "waiting" : undefined;
}

/**
 * What settling a session does. `entries` are in line order. Lapsed holds end; the spots then free (capacity minus booked
 * dogs minus live holds) go to the first waiting dogs.
 */
export function planSettlement<E extends { holdExpiresAt: Date | null }>(input: {
	capacity: number;
	bookedDogs: number;
	entries: readonly E[];
	now: Date;
}): { lapsed: E[]; offered: E[] } {
	const { capacity, bookedDogs, entries, now } = input;
	const holds = entries.filter((entry) => entry.holdExpiresAt !== null);
	const live = holds.filter((entry) => ownerPlaceOf(entry, now) !== undefined);
	const waiting = entries.filter((entry) => entry.holdExpiresAt === null);
	return {
		lapsed: holds.filter((entry) => !live.includes(entry)),
		offered: waiting.slice(0, spotsLeft(capacity, bookedDogs + live.length)),
	};
}
```

`lib/bookings/booking-rules.ts`: add to the `BookingProblem` union `{ kind: "unjoinable" }`, `{ kind: "spots-open" }` and
`{ kind: "hold-ended" }`, and change its comment to cover joining and claiming too. Add:

```ts
/** The problem in a refused form response, or null when there is none (no response yet, or a plain error). */
export function problemOf(response: ResponseError | ResponseErrorPayload<BookingProblemPayload> | undefined): BookingProblem | null {
	return response && "payload" in response ? response.payload.problem : null;
}
```

(`import type { ResponseError, ResponseErrorPayload } from "@kithamm/action-response"`.)

`lib/bookings/booking-copy.ts`: new cases in `problemCopy`:

- `unjoinable`: error, title `Some of these dogs can no longer join this waitlist.`
- `spots-open`: info, title `A spot is available. You can book now.`
- `hold-ended`: error, title `This hold has ended.`, body `Nothing was booked. This page shows the session as it is now.`

and these functions:

```ts
/** "16:30", or "16:30 on Sun 20 Dec" when it isn't today in London. Reads after "until". */
export function deadlineLabel(deadline: Date, now: Date): string {
	const day = londonDateOf(deadline);
	const time = formatLondonTime(deadline);
	return calendarDateKey(day) === calendarDateKey(londonDateOf(now)) ? time : `${time} on ${shortDateLabel(day)}`;
}

/** "A spot is held for Biscuit" or "Spots are held for Biscuit and Juniper". */
export function heldForLabel(dogNames: readonly string[]): string {
	return `${dogNames.length > 1 ? "Spots are" : "A spot is"} held for ${joinNames(dogNames)}`;
}

/** Why a dog can't be ticked in the booking or waitlist form, or undefined when it can. */
export function dogUnavailableReason(dog: { alreadyBooked: boolean; place?: OwnerPlace }): string | undefined {
	if (dog.alreadyBooked) return "Already booked in this session";
	return dog.place ? "Already on the waitlist" : undefined;
}

/** The decline dialog's body. */
export function declineDialogBody(context: string, dogNames: readonly string[]): string {
	const passes = dogNames.length > 1 ? "The spots pass" : "The spot passes";
	return `${context}, for ${joinNames(dogNames)}. ${passes} to the next dog in line. You can join the waitlist again if the session is still full.`;
}
```

`lib/bookings/flash.ts`: add to `flashSchema`

```ts
z.object({ kind: z.literal("joined"), dogs: z.array(z.string().min(1).max(DOG_NAME_MAX)).min(1).max(MAX_DOGS) }),
z.object({ kind: z.literal("declined"), spots: z.number().int().min(1).max(MAX_DOGS) }),
z.object({ kind: z.literal("left"), dog: z.string().min(1).max(DOG_NAME_MAX) }),
z.object({ kind: z.literal("not-waiting") }),
```

with messages: `joined` success `Biscuit is on the waitlist.` / `Biscuit and Juniper are on the waitlist.`; `declined`
success `You have given up the spot.` (`the spots.` when more than one); `left` success `Biscuit has left the waitlist.`;
`not-waiting` info `This was already removed from the waitlist.` No bodies.

`lib/admin/studio-rules.ts`:

- `capacityBelowBookedMessage(startsAt: Date, booked: number, held = 0)`: with `held` 0 the text is unchanged. Otherwise,
  with `total = booked + held`: `${when} has ${total} ${total === 1 ? "spot" : "spots"} booked or held; capacity can't go below ${total}.`
  (Reworded in review: step 17 changes the code.)
- Add:

  ```ts
  export const ADMIN_CANCEL_GONE_MESSAGE = "This booking was already cancelled.";
  export const ADMIN_CANCEL_STARTED_MESSAGE = "This session has already started, so its bookings can't be cancelled.";
  export const ADMIN_CANCEL_FAILED_MESSAGE = "We could not cancel this booking. Try again in a moment.";

  /** A session edits must leave alone: a dog is booked into it, or is on its waitlist (waiting or held). */
  export function countsAsBooked(count: { bookingDogs: number; waitlistEntries: number }): boolean {
  	return count.bookingDogs > 0 || count.waitlistEntries > 0;
  }

  /** "Booking cancelled. A spot is held for Biscuit until 16:30." The second sentence only when a spot was offered. */
  export function bookingCancelledMessage(offer: { dogNames: readonly string[]; deadline: Date } | undefined, now: Date): string {
  	if (!offer) return "Booking cancelled.";
  	return `Booking cancelled. ${heldForLabel(offer.dogNames)} until ${deadlineLabel(offer.deadline, now)}.`;
  }

  /** The admin's cancel dialog: the owner and every dog on the booking. */
  export function adminCancelDialogBody(ownerName: string, dogNames: readonly string[]): string {
  	return `${ownerName}'s booking for ${joinNames(dogNames)}. The whole booking is cancelled. This cannot be undone.`;
  }
  ```

Done when: `npm run checks` passes.

### 3. Locks, settling and emails
Files: `lib/bookings/session-locks.ts`, `lib/waitlist/settle-session.ts`, `lib/email/waitlist-emails.ts`,
`lib/waitlist/send-waitlist-emails.ts` (all new)

`lib/bookings/session-locks.ts` (`import "server-only"`; `type LockDb = Pick<typeof prisma, "$queryRaw">` with a type-only
import, as `lib/admin/studio-locks.ts`):

```ts
// Every write takes its locks in one order, so no two can deadlock: the studio lock (admin edits only), then session rows
// by id, then dog rows by id.

/** Locks these sessions of the demo. Bookings, cancels, waitlist writes and the hold job on one session then run one at a time. */
export async function lockSessions(db: LockDb, demoSessionId: string, sessionIds: readonly string[]): Promise<void> {
	if (sessionIds.length === 0) return;
	await db.$queryRaw`SELECT 1 FROM "ClassSession" WHERE id = ANY(${[...sessionIds]}) AND "demoSessionId" = ${demoSessionId} ORDER BY id FOR UPDATE`;
}

/** Locks the owner's dogs among `dogIds`. Take the session locks first. */
export async function lockOwnerDogs(db: LockDb, scope: { demoSessionId: string; ownerUserId: string }, dogIds: readonly string[]): Promise<void>
// the statement bookSession uses today, moved here
```

`lib/waitlist/settle-session.ts` (`import "server-only"`):

```ts
/** Spots one owner was offered, or lost, in one session with one deadline: one email. */
export type WaitlistNotice = {
	sessionId: string;
	ownerUserId: string;
	dogNames: string[];
	deadline: Date;
	className: string;
	instructorName: string;
	startsAt: Date;
	endsAt: Date;
};
export type WaitlistEvents = { offers: WaitlistNotice[]; lapses: WaitlistNotice[] };

type SettleDb = Pick<typeof prisma, "classSession" | "waitlistEntry">;

export function noWaitlistEvents(): WaitlistEvents {
	return { offers: [], lapses: [] };
}

/**
 * Ends the session's lapsed holds and holds every free spot for the next dogs in line. Call it inside a transaction that
 * already holds the session's lock (lockSessions), after the change that may have freed a spot. Send the returned events'
 * emails only after the commit. A session that has started is left alone: its waitlist is over.
 */
export async function settleSession(db: SettleDb, scope: { demoSessionId: string; sessionId: string; now: Date }): Promise<WaitlistEvents>

/** settleSession for several locked sessions, one after another. */
export async function settleSessions(db: SettleDb, scope: { demoSessionId: string; sessionIds: readonly string[]; now: Date }): Promise<WaitlistEvents>
```

`settleSession`:
1. `db.classSession.findFirst({ where: { id: sessionId, demoSessionId, startsAt: { gt: now } } })`, selecting `startsAt`,
   `endsAt`, `capacity`, class type and instructor `name`, `_count.bookingDogs`, and `waitlistEntries` ordered by
   `WAITLIST_ORDER` with `id`, `ownerUserId`, `holdExpiresAt`, `dog.name`.
2. No session or no entries: return `noWaitlistEvents()`.
3. `planSettlement(...)`. If `lapsed` isn't empty, `deleteMany` those ids. If `offered` isn't empty, `updateMany` those ids
   with `holdExpiresAt: holdDeadline(now, startsAt)`.
4. Return notices grouped by owner and deadline (a `Map` keyed `` `${ownerUserId}|${deadline.getTime()}` ``), dog names in
   line order. A lapse's deadline is the entry's own `holdExpiresAt`.

`settleSessions` first reads which of `sessionIds` have any entry (`classSession.findMany` with
`waitlistEntries: { some: {} }`, `orderBy: { id: "asc" }`), then calls `settleSession` for each in a `for` loop (one
transaction, so not in parallel) and joins the arrays. An empty `sessionIds` returns no events without a query.

`lib/email/waitlist-emails.ts` (pure, as `booking-emails.ts`), each returning `EmailContent` with `STUDIO_SIGN_OFF`:

- `spotHeldEmail({ dogNames, className, instructorName, startsAt, endsAt, deadline, bookUrl, now })`
  - subject: `${heldForLabel(dogNames)}: ${sessionContext(className, startsAt)}`
  - `Hello,`
  - one dog: `A spot has opened in ${className} with ${instructorName} on ${longWhenLabel(startsAt, endsAt)}. It is held for ${names} until ${deadlineLabel(deadline, now)}.`
    More: `Spots have opened in ... They are held for ...`
  - `Book or decline it here: ${bookUrl}` (`them` for more)
  - `If you do nothing, it passes to the next dog in line.` (`they pass` for more)
- `holdLapsedEmail({ dogNames, className, startsAt, deadline, now })`
  - subject: `Hold ended: ${sessionContext(className, startsAt)}`
  - `Hello,`
  - `The spot held for ${names} was not claimed by ${deadlineLabel(deadline, now)}, so it has been released.` More: `The spots held for ... were not claimed by ..., so they have been released.`
  - `You can join the waitlist again if the session is still full.`
- `studioCancellationEmail({ dogNames, className, startsAt })`
  - subject: `Booking cancelled: ${sessionContext(className, startsAt)}`
  - `Hello,`
  - `The studio has cancelled your booking for ${names} in ${className} on ${longDateLabel(londonDateOf(startsAt))} at ${formatLondonTime(startsAt)}.`
  - `You are welcome to book another session at any time.`

`lib/waitlist/send-waitlist-emails.ts` (`import "server-only"`): `sendWaitlistEmails(demoSessionId: string, events: WaitlistEvents): Promise<void>`.
Lapses first, then offers, one `await sendOwnerEmail({ demoSessionId, ownerUserId }, content, { sessionId })` at a time.
`bookUrl` is `new URL(bookSessionPath(sessionId), siteUrl()).href`. It logs nothing itself and never throws, because
`sendOwnerEmail` doesn't.

Done when: `npm run checks` passes.

### 4. Spots left and waitlist reads
Files: `lib/dal/bookings.ts`, `lib/dal/studio.ts`, `lib/dal/admin.ts` (change)

A held spot is any entry with a deadline, past or not:
`waitlistEntries: { where: { holdExpiresAt: { not: null } } }` inside `_count.select`.

`lib/dal/bookings.ts`:
- `findBookingSession` and `listAlternativeSessions`: count held spots too, and pass `bookingDogs + waitlistEntries` to
  `spotsLeft`.
- `BookingDogOption = OwnerDog & { alreadyBooked: boolean; place?: OwnerPlace }`.
  `listBookingDogOptions(classSessionId: string, now: Date = new Date())` also selects
  `waitlistEntries: { where: { classSessionId }, select: { holdExpiresAt: true } }` and sets `place` with `ownerPlaceOf`
  only when there is one (`...(place ? { place } : {})`).
- New:

  ```ts
  export type OwnerWaitlistEntry = {
  	id: string;
  	sessionId: string;
  	startsAt: Date;
  	endsAt: Date;
  	className: string;
  	ownerAttends: boolean;
  	dog: { id: string; name: string; avatar: number };
  	place: { kind: "waiting"; number: number } | { kind: "held"; until: Date };
  };
  /** The owner's dogs waiting for, or holding a spot in, sessions that haven't started: soonest session first, then line order. */
  export async function listOwnerWaitlist(now: Date): Promise<OwnerWaitlistEntry[]>
  ```

  Query `waitlistEntry` by `demoSessionId`, `ownerUserId` and `classSession: { startsAt: { gt: now } }`, ordered by
  `[{ classSession: { startsAt: "asc" } }, ...WAITLIST_ORDER]`. Within `classSession` also select
  `waitlistEntries: { where: { holdExpiresAt: null }, orderBy: WAITLIST_ORDER, select: { id: true } }`; `number` is the
  entry's index there plus 1. Drop holds past their deadline.

`lib/dal/studio.ts`: `TimetableSession` gains `ownerPlace?: OwnerPlace["kind"]`, and `bookedDogs`'s comment becomes "how many
spots are taken: booked dogs plus held spots". In the signed-in query count held spots into `bookedDogs`, select
`waitlistEntries: { where: { ownerUserId: user.id }, select: { holdExpiresAt: true } }`, and add `ownerPlace` from
`strongestPlace(entries, now)` only when it is set: a test compares the signed-in and signed-out objects' keys, so never add
the key as `undefined`. An admin has no entries, so gets none. The signed-out branch doesn't change.

`lib/dal/admin.ts`: `AdminAttendee` gains `bookingId: string` and `bookingDogNames: string[]` (every dog on that booking,
grouped from the rows already read). `AdminSessionDetail` gains
`waitlist: { id: string; ownerName: string; dogName: string; heldUntil: Date | null }[]`: entries in `WAITLIST_ORDER`, held
ones first; `ownerName` is `ownerUser.name`. The week view doesn't change.

Done when: `npm run checks` passes, and the timetable, booking page and admin session page look as before.

### 5. Booking and owner cancelling
Files: `lib/bookings/action-helpers.ts` (new), `app/actions/bookings.ts` (change)

`lib/bookings/action-helpers.ts` (`import "server-only"`), shared with step 8:
- `readDogIds(formData)`: moved unchanged from `bookings.ts`.
- `flashToAccount(flash: BookingFlash): Promise<never>`: today's `flashAndRedirect`, moved and renamed.
- `refusal(sessionId: string, problem: BookingProblem, selected: string[]): ResponseErrorPayload<BookingProblemPayload>`:
  revalidates `bookSessionPath(sessionId)` and returns the `errPayload` that `refuse` builds today. The caller logs.

`bookSession`: keep the messages and the order of the answers. Declare `let events = noWaitlistEvents();` before the `try`.
Inside the transaction:
1. `lockSessions(tx, demoSessionId, [sessionId])`, then `const now = new Date();` (remove the earlier one).
2. Load the session: missing, then started, as today.
3. `events = await settleSession(tx, { demoSessionId, sessionId, now });`
4. `lockOwnerDogs`, then the live-dog check, as today.
5. Refuse `unbookable` if any chosen dog is already booked **or** has a `waitlistEntry` in this session.
6. `spotsLeft(capacity, booked + held)`, `held` being `tx.waitlistEntry.count({ where: { classSessionId: sessionId, holdExpiresAt: { not: null } } })`.
   Then full, too-many and the insert, as today.

After the `try/catch`, before looking at the outcome: `await sendWaitlistEmails(demoSessionId, events);`. A refusal still
commits the settling, so its emails must go. A thrown error rolled it back, and the `catch` returns before this line.

`cancelBooking`: one transaction.
1. `findFirst` the booking (`id`, `demoSessionId`, `ownerUserId`) selecting `classSessionId`. None: `already-cancelled`.
2. `lockSessions`, then `const now = new Date()`.
3. Read it again with today's `select`, because it may have gone while waiting. None: `already-cancelled`. Started: `started`.
4. `tx.booking.deleteMany` with today's `where`, then `events = await settleSession(...)`.

Outcomes, logs, the cancellation email and the flashes stay. Send the waitlist emails after the cancellation email.

Done when: `npm run checks` passes; booking and cancelling work as before in the browser.

### 6. Removing a dog
Files: `app/actions/dogs.ts` (change)

`removeDog` must lock sessions before the dog. It finds the sessions without a lock, so it checks again once it holds them:

```ts
/** The dog's upcoming sessions, booked or waitlisted: the ones its removal frees a spot or a place in. */
async function sessionsWithDog(
	tx: Pick<typeof prisma, "classSession">,
	scope: { demoSessionId: string; ownerUserId: string; dogId: string; now: Date },
): Promise<string[]> {
	const dog = { dogId: scope.dogId, dog: { ownerUserId: scope.ownerUserId } };
	const rows = await tx.classSession.findMany({
		where: {
			demoSessionId: scope.demoSessionId,
			startsAt: { gt: scope.now },
			OR: [{ bookingDogs: { some: dog } }, { waitlistEntries: { some: dog } }],
		},
		select: { id: true },
	});
	return rows.map((row) => row.id);
}
```

Transaction outcome: `{ kind: "removed"; name: string } | { kind: "gone" } | { kind: "retry" }`.
1. `const now = new Date()`; `const sessionIds = await sessionsWithDog(...)`; `lockSessions`; `lockOwnerDogs(tx, scope, [dogId])`.
2. Load the live dog. None: `gone`.
3. Call `sessionsWithDog` again. If it returns an id not in `sessionIds`, the dog was booked or joined a waitlist in between:
   return `retry`. Nothing has been written, and locking that session now would break the lock order.
4. `tx.waitlistEntry.deleteMany({ where: { dogId } })` (started sessions' rows too, or the dog's delete would fail).
5. Today's upcoming-booking deletes.
6. `events = await settleSessions(tx, { demoSessionId, sessionIds, now })`.
7. Today's soft or hard delete of the dog.

Run it in a loop of at most `MAX_REMOVE_ATTEMPTS = 3` inside the existing `try`, each attempt its own `$transaction`; if the
last still says `retry`, throw `new Error("The dog's sessions kept changing")` so the existing `catch` answers. Reset
`events = noWaitlistEvents()` at the start of each attempt. After a removal, `sendWaitlistEmails`, then the existing flash.

Done when: `npm run checks` passes; removing a dog works as before.

### 7. Class type and slot edits
Files: `app/actions/studio/class-types.ts`, `app/actions/studio/slots.ts`, `lib/admin/studio-locks.ts` (change)

`updateClassType`: the upcoming sessions also select `waitlistEntries: { select: { holdExpiresAt: true } }`. For each,
`held` is its **live** holds only (`ownerPlaceOf(entry, now)?.kind === "held"`): lapsed ones end in this same transaction.
- `mostBooked` compares `bookingDogs + held`, earliest on a tie as today. Refuse when it is above the new capacity, with
  `capacityBelowBookedMessage(startsAt, booked, held)`.
- The duration change skips sessions where `countsAsBooked({ bookingDogs, waitlistEntries: waitlistEntries.length })`.
- After the capacity and duration updates: `events = await settleSessions(tx, { demoSessionId, sessionIds: <all upcoming ids>, now })`.
  This offers a raised capacity's new spots, session by session.
- After the refusal check: `await sendWaitlistEmails(demoSessionId, events)`, then the existing log, revalidation and `ok`.

`updateSlot` and `removeSlot`: add `waitlistEntries: true` to the `_count` select and split kept from deleted sessions with
`countsAsBooked(session._count)`. The messages don't change.

`lib/admin/studio-locks.ts`: the comment on `lockStudio` also names waitlist writes as taking session rows only.

Done when: `npm run checks` passes; saving a class type and a slot works as before.

### 8. Waitlist actions
Files: `app/actions/waitlist.ts` (new)

`"use server"`, `createLogger("waitlistActions")`, ids only in logs. Each action: `requireOwner()` first, `isRecordId` checks
(a bad session id is `err(BOOKING_SESSION_GONE_MESSAGE, "NOT_FOUND")`, as in `bookSession`), one `$transaction` starting with
`lockSessions` and then `const now = new Date()`, `sendWaitlistEmails` after the commit, then a refusal or `flashToAccount`
outside any `try/catch`. `log.warn` each refusal, `log.info` each success, `log.error` with `toError` in the `catch`.

`joinWaitlist(sessionId: string, _prev: BookingFormResponse | undefined, formData: FormData): Promise<BookingFormResponse>`
1. `readDogIds`: null is refused `unjoinable` with no selection; none is refused `no-dogs`.
2. Lock, load the session: missing is `NOT_FOUND`; started is refused `started`.
3. `settleSession`, then `lockOwnerDogs`.
4. Load the live dogs with `bookSession`'s query. Any missing, already booked in, or with an entry in this session: refuse
   `unjoinable`.
5. If `spotsLeft(capacity, booked + held) > 0`: refuse `spots-open`.
6. `tx.waitlistEntry.createMany` with one `joinedAt: now` for all.
7. Flash `{ kind: "joined", dogs }`, names in list order.

`P2002` or `P2003` is refused `unjoinable`; anything else is `err(WAITLIST_JOIN_FAILED_MESSAGE, "SERVER")`.

`claimSpots(sessionId, _prev, formData): Promise<BookingFormResponse>` (same types)
1. `readDogIds`: null is refused `unbookable`; none is `no-dogs`.
2. Lock, load the session with `bookSession`'s select; missing and started as above.
3. Before settling, read which chosen dogs have an entry of this owner with `holdExpiresAt: { lte: now }`: `lapsedIds`.
4. `settleSession`, `lockOwnerDogs`, live-dog check (`unbookable`).
5. Read the owner's entries for the chosen dogs with `holdExpiresAt: { gt: now }`. If any chosen dog has none, nothing is
   booked. The answer is `hold-ended` when none of those missing dogs is booked in the session and at least one is in
   `lapsedIds` or passes `shownDeadlinePassed`; otherwise `unbookable`.
6. Create the booking exactly as `bookSession` does, and delete those entries. No spot count is needed: each held spot was
   already counted as taken, and booking it changes nothing.
7. Send `bookingConfirmationEmail`, then flash `booked`, both as `bookSession` does.

```ts
/**
 * Whether the deadline the form showed for this dog has passed. The job may have deleted the hold already, so this is the
 * only way to say "This hold has ended" rather than "no longer". It chooses the wording and nothing else.
 */
function shownDeadlinePassed(formData: FormData, dogId: string, now: Date): boolean {
	const shown = formData.get(`until:${dogId}`);
	return typeof shown === "string" && Date.parse(shown) <= now.getTime();
}
```

`P2002`/`P2003` is refused `unbookable`; anything else is `err(BOOKING_SAVE_FAILED_MESSAGE, "SERVER")`.

`declineSpots(sessionId: string, dogIds: string[]): Promise<ActionResponse>`: the dogs are the ones the dialog named, so a
spot offered since then isn't given up unseen. Check `Array.isArray(dogIds)`, 1 to `MAX_DOGS` items, all `isRecordId`; a bad
value or a missing session flashes `not-waiting`.
1. Lock and load the session. Started flashes `started`.
2. Delete the owner's entries for those dogs with `holdExpiresAt: { gt: now }`, keeping the count.
3. Only then `settleSession`: settling first could offer a spot to a dog this then deletes.
4. Count 0 flashes `not-waiting`; otherwise `{ kind: "declined", spots: count }`.

Failure: `err(HOLD_DECLINE_FAILED_MESSAGE, "SERVER")`.

`leaveWaitlist(_prev: ActionResponse | undefined, formData: FormData): Promise<ActionResponse>`: the entry id is the `entry`
field. In the transaction: `findFirst` the owner's entry for its `classSessionId` (none: `not-waiting`), lock that session,
read the entry again with its dog's name and the session's start (none: `not-waiting`; started: `started`), delete it, then
`settleSession`. If the dog had been offered a spot since the page loaded, leaving gives that up too and it passes on. An
entry whose hold has already lapsed is settled, not left: `not-waiting`. Flash `{ kind: "left", dog: name }`. Failure:
`err(WAITLIST_LEAVE_FAILED_MESSAGE, "SERVER")`.

Done when: `npm run checks` passes.

### 9. Admin cancels a booking
Files: `app/actions/studio/bookings.ts` (new)

`cancelBookingAsStudio(bookingId: string): Promise<ActionResponse>`, logger `studioBookingActions`:
1. `requireAdmin()`. A bad id is `err(ADMIN_CANCEL_GONE_MESSAGE, "NOT_FOUND")`.
2. One transaction: find the booking by `id` and `demoSessionId` for its `classSessionId`; `lockSessions`; `now`; read it
   again with `ownerUserId`, the session's start and class name, and its dogs' names in the order `cancelBooking` uses. Gone
   (either read): `gone`. Started: `started`. Then `tx.booking.delete` and `settleSession`. No studio lock: it changes no
   class type or slot.
3. `catch`: log, return `err(ADMIN_CANCEL_FAILED_MESSAGE, "SERVER")`.
4. After the commit: if `ownerUserId` isn't null, `sendOwnerEmail(..., studioCancellationEmail(...), { bookingId })`. Then
   `sendWaitlistEmails`.
5. Revalidate `ADMIN_PATH`, `TIMETABLE_PATH`, `ACCOUNT_PATH` and, when the session is known, `adminSessionPath(sessionId)`;
   also for `gone` and `started`, so the page catches up.
6. `gone`: `err(ADMIN_CANCEL_GONE_MESSAGE, "NOT_FOUND")`. `started`: `err(ADMIN_CANCEL_STARTED_MESSAGE, "CONFLICT")`.
   Success: `ok(bookingCancelledMessage(offer, new Date()))`, `offer` being all of `events.offers`' dog names together with
   the first one's deadline (all offers from one settling share it), or undefined with no offers.

Done when: `npm run checks` passes.

### 10. The 5-minute job
Files: `lib/waitlist/expire-holds.ts`, `app/api/maintenance/expire-holds/route.ts` (new)

```ts
// Sessions settled per run at most. A backlog (after downtime) clears over later runs, soonest session first.
export const EXPIRE_BATCH_SIZE = 100;
export type ExpireHoldsResult = { settled: number; failed: number; remaining: boolean };

/** Ends lapsed holds in live demos' upcoming sessions and passes each spot on. A failed read throws. */
export async function expireHolds(now: Date = new Date()): Promise<ExpireHoldsResult>
```

Read `take: EXPIRE_BATCH_SIZE + 1` sessions (`id`, `demoSessionId`) with `startsAt: { gt: now }`,
`demoSession: { expiresAt: { gt: now } }` and `waitlistEntries: { some: { holdExpiresAt: { lte: now } } }`, ordered by
`startsAt`, then `id`. For each of the first `EXPIRE_BATCH_SIZE`: its own `try` and `$transaction` (`lockSessions`, then
`settleSession` with a fresh `new Date()` read after the lock; the run's `now` only chooses the candidates, see step 16),
then `sendWaitlistEmails`. A failure is logged with `sessionId`, counted, and the loop
goes on; the next run retries it. `remaining` is true when there were more candidates or any failed. End with
`log.info("Ended lapsed holds", { settled, failed, remaining })` (logger `holdExpiry`). An overlapping run is harmless: the
lock makes it wait, and it then finds nothing lapsed.

The route copies `purge-demos/route.ts`: `checkMaintenanceAuth` first, a bare 401 on refusal, `200 { settled, remaining }`,
500 on a throw. Its comment says it runs every 5 minutes. `proxy.ts` already leaves out `api/maintenance`, and the nginx
location already covers `/api/maintenance/`; change neither.

Done when: `npm run checks` passes, and
`curl -i -X POST -H "Authorization: Bearer <MAINTENANCE_SECRET>" http://localhost:3000/api/maintenance/expire-holds` answers
200 with the secret and 401 without.

### 11. My bookings: the Waitlist table
Files: `app/account/_components/WaitlistTable.tsx` (new), `app/account/page.tsx` (change)

Follows `UpcomingBookings`. The page adds `listOwnerWaitlist(now)` to its `Promise.all`, maps the rows, and renders the table
between Upcoming (or its empty state) and Past, only when there are rows.

```ts
export type WaitlistRow = {
	id: string;
	className: string;
	ownerAttends: boolean;
	when: string; // shortWhenLabel
	context: string; // "Biscuit, Doga, Sun 20 Dec at 10:00"
	dog: { id: string; name: string; avatar: number };
	status: string; // "Number 1 in line" or "Held until 16:30"
	/** The booking page, for a held spot. Null while waiting. */
	claimHref: string | null;
};
```

`WaitlistTable` (`"use client"`): `DataTable` with caption `Waitlist` and columns Class, When, Dog, Status, Actions (`srOnly`).
Class has the "Owner joins" badge as in Upcoming, Dog uses `BookingDogs` with one dog, Status is
`<Badge tone={claimHref ? "warning" : "muted"}>`. Actions:
- held: `<ButtonLink href={claimHref} size="sm">Claim spot<span className="sr-only"> {context}</span></ButtonLink>`. There
  is no Leave: giving it up is Decline on the booking page.
- waiting: `<form action={formAction} onSubmit={() => setLeavingId(row.id)}>` with `<input type="hidden" name="entry" value={row.id} />`
  and a submit `Button` (`danger-quiet`, `sm`): `Leave<span className="sr-only"> the waitlist: {context}</span>`, or `Leaving…` and
  `pending` on the row in flight. A plain form, so it works without JavaScript.

One `useActionState(leaveWaitlist, undefined)` serves the table. A failure shows the same focused error `AlertBanner` above
the table as `UpcomingBookings` (id `waitlist-leave-error`, the `EXPIRED` sign-in link included), naming the row.

Done when: `npm run checks` passes; My bookings looks the same with an empty waitlist.

### 12. Booking page
Files: `app/book/_components/ResponseAlert.tsx`, `StartedAlert.tsx`, `HeldSpotPanel.tsx` (new), `DogCheckbox.tsx`,
`BookingPanel.tsx`, `app/book/[id]/page.tsx`, `app/book/page.tsx` (change)

`StartedAlert({ ref })`: the "This session has already started." banner `BookingPanel` renders today, moved out. Use it in
`BookingPanel`, `HeldSpotPanel` and `app/book/page.tsx`.

`ResponseAlert({ response, id, ref })`: `BookingPanel`'s `failureAlert` moved out. `response` is a `BookingFormResponse` or a
`ResponseError`; it shows `problemCopy(problem)` when `problemOf(response)` is set, else the message with the `EXPIRED` sign-in link.

`DogCheckbox`: props become `{ dog: OwnerDog; unavailable?: string; note?: string; defaultChecked: boolean; onChange: (checked: boolean) => void }`.
The input is disabled when `unavailable` is set. The second line is `unavailable ?? note ?? breed and age`.

`BookingPanel`: add one prop, optional like `SessionCard`'s `bookHref`:

```ts
/** Joins the waitlist. Without it the full state offers no waitlist form. */
joinAction?: (previous: BookingFormResponse | undefined, formData: FormData) => Promise<BookingFormResponse>;
```

Hooks can't be conditional, so call `useActionState(joinAction ?? bookAction, undefined)` as `[joinState, joinFormAction, joining]`,
beside the existing one. One component holds both forms on purpose: when a spot opens or the session fills between loading and
pressing, the page swaps forms and the message, the focus and the ticked dogs carry over.

- `bookProblem = problemOf(state)`, `joinProblem = problemOf(joinState)`.
- `view`: `started` if either problem is `started`; `full` if `bookProblem` is `full`, `status` is `open` and `joinProblem`
  isn't `spots-open`; else `status`.
- `selected` starts from whichever response has a payload. Selectable dogs are those with no `dogUnavailableReason(dog)`;
  pass that as `unavailable`.
- Focus: a second effect like the existing one, for `joinState`. `alertRef` goes on exactly one alert per view.
- **Open view:** as today. Its alert is the booking failure when there is one other than `full`; otherwise the join response
  when it is `spots-open`. `aria-describedby` follows.
- **Full view:** the full alert, then the join form when `joinAction` is given, then the other sessions as today. The join
  form's own failure is `joinState`, unless it is `spots-open`; `alertRef` goes on it when shown, else on the full alert.

The join form, in the same `grid gap-5` form layout:
- fieldset, legend `Which dogs should wait?` (the booking legend's classes), the `DogCheckbox` grid
- hint, id `waitlist-hint`, `text-sm text-ink-muted`: `If a spot opens we hold it for two hours and write to you in the demo inbox.`
- the failure as `ResponseAlert`, id `waitlist-error`; the fieldset is described by the hint and, when shown, the error
- `Button` submit, `lg`: `Join waitlist`, `Joining…` while pending; and the quiet Cancel link to `/timetable`
- when no dog can be ticked, leave out the button and the hint reads `Your dogs are already booked or waiting.`, with a
  secondary `ButtonLink` `View my bookings` to `ACCOUNT_PATH`

`HeldSpotPanel` (`"use client"`), props:

```ts
{
	holds: { dog: OwnerDog; until: string /* ISO */; untilLabel: string }[];
	context: string; // sessionContext
	claimAction: (previous: BookingFormResponse | undefined, formData: FormData) => Promise<BookingFormResponse>;
	declineAction: (dogIds: string[]) => Promise<ActionResponse>;
	/** The usual booking panel, shown below the hold. */
	children: ReactNode;
}
```

It is always rendered, even with no holds, so its message survives when the hold it was about is gone.
- `useActionState(claimAction, undefined)`, and a second `useActionState` for decline dispatched in `startTransition`, as
  `UpcomingBookings` does. Focus the alert after either fails.
- A claim refused as `started`: render only `StartedAlert`.
- With holds: a `Card as="section" emphasis` labelled by its `h2` (`text-2xl`): `heldForLabel(names)`. Inside, the form: a fieldset with
  legend `Which dogs are taking their spot?`; per hold a `DogCheckbox` with note `Held until ${untilLabel}` and a hidden input
  `until:${dog.id}` with `until`; a muted line `If you do nothing, the spot passes to the next dog in line.` (`the spots pass`
  for more); the alert (id `hold-error`); then `Button` submit `lg` `Claim spot` with sr-only ` ${context}` (`Claiming…` while
  pending; reworded in review from `Book`, step 18 changes the code), and a `ConfirmDialog`: trigger `Decline` (`danger-quiet`, `lg`, `triggerContext={context}`, `Declining…` while
  pending), title `Give up this spot?` (`these spots?`), confirm `Give up spot` (`spots`), cancel `Keep spot` (`spots`), body
  `declineDialogBody(context, names)`.
- Boxes start ticked. Track the **unticked** ids in state, so a spot offered later starts ticked; the first value is the
  holds missing from a refused response's `selected`, or none.
- With no holds: the alert alone, if there is one. `children` always follow.

`app/book/[id]/page.tsx`: pass `now` to `listBookingDogOptions`. `held` is the dogs whose `place?.kind` is `held`; `others` the
rest. `status` and `alternatives` as today, `dogCount` being all live dogs.

```tsx
<BookPageFrame>
	<BookingSummary session={session} />
	<HeldSpotPanel
		holds={status === "started" ? [] : holds}
		context={sessionContext(session.classType.name, session.startsAt)}
		claimAction={claimSpots.bind(null, session.id)}
		declineAction={declineSpots.bind(null, session.id)}
	>
		{held.length > 0 && others.length === 0 && status !== "started" ? null : (
			<BookingPanel {/* as today */} dogs={others} joinAction={joinWaitlist.bind(null, session.id)} />
		)}
	</HeldSpotPanel>
</BookPageFrame>
```

`HeldSpotPanel` returns a fragment, so the frame's `grid gap-6` spaces it. It works at 375px as the booking form does: the
checkbox grid is one column below `sm`, and the button row wraps.

Done when: `npm run checks` passes. In a fresh demo, a full session shows the join form; joining lands on My bookings with the
flash and the row; Leave removes it.

### 13. Timetable card
Files: `app/timetable/_components/SessionCard.tsx`, `app/timetable/page.tsx`, `components/ui/Button.tsx`,
`components/ui/button-classes.ts` (change)

`SessionCard` gains `ownerPlace?: OwnerPlace["kind"]`; the page passes `session.ownerPlace`. With a `bookHref` there is always one
`ButtonLink` to it, `sm`, with today's classes and sr-only context:
- `ownerPlace === "held"` (full or not): `Claim spot`, primary
- full and `waiting`: `On waitlist`, secondary
- full: `Join waitlist`, secondary
- otherwise `Book`, primary

The "Full" badge and sunken style stay. The disabled Full button goes, so update the component's comments, and the two
comments in `Button.tsx` and `button-classes.ts` that name "the timetable's Full" (keep the `aria-disabled` behaviour, which
has its own tests).

Done when: `npm run checks` passes. Signed out, "Join waitlist" goes to sign-in and, after creating a demo, to the same
session's booking page.

### 14. Admin session page
Files: `app/admin/_components/AdminNotice.tsx` (moved), its five importers in `app/admin/classes/` (change),
`app/admin/sessions/[id]/_components/CancelBookingButton.tsx` (new), `app/admin/sessions/[id]/page.tsx` (change)

- `git mv` `AdminNotice.tsx` and update the imports in `classes/page.tsx`, `ClassTypeForm`, `SlotForm`,
  `RemoveClassTypeButton` and `RemoveSlotButton`.
- `CancelBookingButton({ bookingId, context, dialogBody })`: `RemoveClassTypeButton`'s pattern with `cancelBookingAsStudio`.
  Trigger `Cancel booking` (`Cancelling…`), `danger-quiet`, `sm`, title `Cancel this booking?`, confirm `Cancel booking`,
  cancel `Keep booking`. The result is an admin notice that takes focus.
- Page: wrap everything below `AdminHeader` in `AdminNoticeProvider`. While the session is upcoming, attendees get a last
  `Actions` column (`srOnly`) with the button on every row: `context` is `` `${dogName}, ${ownerName}` ``, body
  `adminCancelDialogBody(ownerName, bookingDogNames)`.
- While the session is upcoming, a `Held` figure follows `Booked` (entries with `heldUntil`), and, when `waitlist` has rows, a
  second `DataTable` sits `mt-10` below the attendees or their empty state: caption `Waitlist`, columns Place, Owner, Dog,
  Status. Place is the number in line for waiting dogs; for held ones `–` (`aria-hidden`) with sr-only `Not in line`. Status is
  `Waiting` or `Held until ${deadlineLabel(heldUntil, now)}`. No actions.
- Once it has started, none of this shows.

Done when: `npm run checks` passes and the description's first "Done when" works end to end: join a Wednesday Anxious Dog
Calm session with Biscuit, switch to admin, cancel a regular's booking, switch back, find the email, "Claim spot" and the
hold, and book it.

### 15. FAQ and docs
Files: `lib/content/faq.tsx`, `docs/data-model.md`, `docs/deployment.md`, `docs/engineering-conventions.md`,
`deploy/demo-maintenance.md`, `.env.example` (change)

- FAQ, before `real-studio`: id `full-class`, question `What if a class is full?`, answer `Join the waitlist. If a spot opens we hold it for your dog for two hours and write to you in the demo inbox. Your dog need not do anything.`
- `docs/data-model.md`: a `### Waitlist` section after Bookings: the model and its rules, what frees a spot, settling, when
  entries are deleted, the job, started sessions. Correct the "Spots left everywhere" and "Cancelling deletes" lines, and "booked
  means at least one `BookingDog`" (now also any waitlist entry).
- `deploy/demo-maintenance.md`: the second route, what it answers, that a missed run only delays passing spots on, and its line for
  the same cron file:

  ```
  # End lapsed waitlist holds and offer each spot to the next dog.
  */5 * * * * deploy curl -fsS --max-time 120 -X POST -H @/etc/nama-stay/maintenance.header http://127.0.0.1:<port>/api/maintenance/expire-holds > /dev/null 2>&1
  ```

- `docs/deployment.md`: name the second job beside the purge, and in set-up step 6. `.env.example`: the
  `MAINTENANCE_SECRET` comment covers both routes.
- `docs/engineering-conventions.md`: the lock order (studio, sessions by id, dogs), and that anything freeing a spot calls
  `settleSession` before it commits and sends the emails after.

Done when: `npm run checks` and `npm run format:check` pass.

### 16. The job reads the time after each lock (feedback request 2)
Files: `lib/waitlist/expire-holds.ts` (change)

A run can wait for locks and emails, so its start time goes stale. The candidate query, the batch and the `now` parameter
stay as they are. Only the transaction changes:

```ts
const events = await prisma.$transaction(async (tx) => {
	await lockSessions(tx, session.demoSessionId, [session.id]);
	// Read after the lock, not at the run's start: a slow run would otherwise offer less than two hours, or offer a spot
	// in a session that has started since.
	return settleSession(tx, { demoSessionId: session.demoSessionId, sessionId: session.id, now: new Date() });
});
```

Add to the function's doc comment: `` `now` only chooses the sessions; each is settled at the time its lock is held. ``
A session that has started since the query needs no code: `settleSession` leaves it alone and returns no events. It still
counts in `settled`.

Done when: `npm run checks` passes and the existing `expire-holds` integration tests still pass.

### 17. Capacity message with held spots (feedback request 13)
Files: `lib/admin/studio-rules.ts` (change)

In `capacityBelowBookedMessage`, change only the last `return`, used when `held` is above 0:

```ts
return `${when} has ${total} ${total === 1 ? "spot" : "spots"} booked or held; capacity can't go below ${total}.`;
```

The message with no held spots ("has 5 dogs booked") and the signature stay. In the doc comment, replace the sentence about
held spots with: `Held spots count too, so once there are any it counts spots: "has 8 spots booked or held".`

Done when: `npm run checks` passes, and `capacityBelowBookedMessage(new Date("2026-12-25T18:00:00Z"), 6, 2)` returns
`Fri 25 Dec, 18:00 has 8 spots booked or held; capacity can't go below 8.`

### 18. The held spot's button reads "Claim spot" (feedback request 19)
Files: `app/book/_components/HeldSpotPanel.tsx` (change)

The timetable card and My bookings already say "Claim spot" for this action. Change only the submit button's text:

```tsx
<Button type="submit" size="lg" pending={claiming}>
	{claiming ? "Claiming…" : "Claim spot"}
	{claiming ? null : <span className="sr-only"> {context}</span>}
</Button>
```

It stays "Claim spot" when several dogs are held. In the component's doc comment, "the dogs ticked, Book and Decline" becomes
"the dogs ticked, Claim spot and Decline". Everything else keeps its wording: `BookingPanel`'s "Confirm booking" and
"Booking…", the timetable's "Book", the spot-held email, and the "Booking confirmed." flash.

Done when: `npm run checks` passes, and the held panel's button is named "Claim spot" plus the session's context, as in
"Claim spot Doga, Sun 20 Dec at 10:00", and reads "Claiming…" while pending. The unit tests listed for step 18 below fail
until the test writer updates them.

## Behaviour the tests must cover

**Rules (unit).** Hold deadline: 2 hours, or the start if sooner. Settling: lapsed out, live holds counted, offers in line
order, never more than the free spots, none when over capacity. Deadline label today, another day, and across a clock change. Each
email's one-dog and several-dog wording. Flashes, tampered cookies included.

**Joining (integration).** Two dogs take two places in list order. Refused, with nothing written: no dogs, a spot on sale,
started, a dog already booked, waiting or removed, another owner's or demo's ids. A double submit leaves one place per dog.

**Offers.** Each trigger (admin cancel, owner cancel, raised capacity, removing a booked dog) offers to the next in line. With
two dogs waiting and one spot, only the first is offered, and declining offers the second. A freed spot with nobody waiting
goes on sale. A capacity raise sends one email per session, and spare spots go on sale.

**Held spots.** Counted as taken on the timetable, the booking page, other sessions and in `bookSession`. Claiming books the
ticked dogs as one booking with one confirmation; an unticked dog keeps its hold.

**Lapsing.** A hold can't be claimed at or after its deadline, before or after the job has run ("This hold has ended." both
times; after the job it relies on the form's `until:<dogId>` field). The job sends the lapsed email and moves the spot on, skips
started sessions and expired demos, is bounded, judges each session at the time it holds the lock (called with an earlier
`now`, it offers a full two hours from the real time, and leaves alone a session that has started since that `now`), carries on after one failure, and does nothing on a second run. The route: 401 without
the secret, POST only.

**Leaving, declining, removing.** Already gone, started, another owner's entry. Decline touches only the dogs named. Leaving
with a held spot passes it on. Removing a dog deletes its places, those in started sessions too, and passes on its hold.

**Admin.** Cancels a regular's or the visitor's booking whole; email only for the visitor's. Refused when gone, started, in
another demo, or called by an owner. Slot edits and removals keep a session with only a waitlist; a duration change skips it; a
capacity below booked plus held is refused, and lapsed holds don't count.

**Races.** Two claims at once; a claim against the job; a booking against an owner cancel; removing a dog while it is being
booked. Never over capacity, no deadlock. **Emails:** a failed send never undoes the write; no names in logs.

**UI.** The four card buttons and their names. The held panel's button: "Claim spot" with the session's context, "Claiming…"
while pending. The booking page's states: full with the form, held alone, held with booking,
held with joining, no dog left to tick. Swapping forms keeps the ticks and focuses the message. The My bookings and admin tables.
Accessibility runs of the full booking page, My bookings with a waitlist, and the admin session page.

### Existing tests that change

| Test | From step | Why |
| --- | --- | --- |
| `__tests__/integration/app/actions/bookings.test.ts`, "returns the cancel-failed message on a database failure" | 5 | Cancelling is now a transaction: fail `prisma.$transaction`, as the dog removal test does, not `prisma.booking.deleteMany` |
| `__tests__/unit/app/account/page.test.tsx` | 11 | Mock `listOwnerWaitlist` and `@/app/actions/waitlist` |
| `__tests__/unit/app/book/page.test.tsx` | 12 | Mock `@/app/actions/waitlist`; the full state now has the join form |
| `__tests__/unit/app/timetable/_components/SessionCard.test.tsx`, `__tests__/unit/app/timetable/page.test.tsx` | 13 | The disabled Full button is now a "Join waitlist" link |
| `__tests__/integration/app/timetable/page.test.ts`, "shows Full with the sunken style" | 13 | "Full" shows once per card, not twice |
| `__tests__/unit/app/pages.test.tsx`, FAQ | 15 | Eight questions, not seven |
| `__tests__/unit/lib/bookings/waitlist-copy.test.ts`, "words the capacity refusal with and without held spots" | 17 | New wording with held spots: "has 6 spots booked or held", "has 1 spot booked or held" |
| `__tests__/integration/app/actions/waitlist-offers.test.ts`, "refuses a capacity below booked plus held, naming the total" | 17 | New wording: "has 2 spots booked or held; capacity can't go below 2." |
| `__tests__/unit/app/book/_components/HeldSpotPanel.test.tsx`, every query for the claim button | 18 | "Book" is now "Claim spot". Change the query that expects the button to be gone too, or it passes without checking anything |
| `__tests__/unit/app/book/page.test.tsx`, "shows only the hold when every dog is held: ticked, with the deadline, Book and Decline" | 18 | The button is now "Claim spot"; the title follows |
| `__tests__/integration/app/actions/contact.test.ts`, the `inbox()` helper | none | Not caused by a build step: an intermittent failure at the gate, already fixed in `047ec25`. Two sends can share a `sentAt` millisecond, so the helper orders by `sentAt` then `id`. No assertion changes |
| `__tests__/a11y/helpers.ts`, `expectNoViolations` | none | Not caused by a build step: an intermittent `document-title` failure at the gate, already changed in `9e36629`. Next drops `<title>` for a few milliseconds during client navigations, so the helper waits for a title and an unchanged `<head>` before each scan. No axe rule or assertion changes |

## Out of scope

As the description's Out list: a waitlist count on the admin week view, admin changes to the waitlist, a waitlist page or nav
link, automatic booking, a choice of hold length, waitlisted regulars, cancelling a whole session, and admin booking dogs in.

## Assumptions

- **Leave doesn't ask first**, as the description asks for a confirmation only on Decline. Its flash is "Biscuit has left the
  waitlist."
- **A held row on My bookings has "Claim spot" and no Leave.** Decline on the booking page gives the spot up.
- **Decline needs JavaScript**, because the kit's `ConfirmDialog` does, as Cancel booking does today. Joining, claiming and
  leaving work without it.
- **The email's booking link is plain text**, as the links in today's emails are: the inbox doesn't make addresses clickable.
- **A lapsed hold the job hasn't reached** isn't shown to the owner, but the admin still sees it as held, since it still
  takes a spot.
- **The admin's Waitlist table shows only when it has rows**, and it and the Held figure go once the session starts.
- **Small wording the description doesn't give** is mine: the join form's hint, the decline dialog and the admin's
  refusals. Kit gave the capacity message with held spots in review.
- **"Claim spot" stays singular for several held dogs**, as on the timetable card, and the spot-held email keeps "Book or
  decline it here": request 19 names only the button.
