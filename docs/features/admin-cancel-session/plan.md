# Admin cancel session: plan

## Approach

One new nullable column, `ClassSession.cancelledAt`. A booking is cancelled when its session is, so bookings and dog rows are
not touched; the cancel only sets the time and deletes the session's waitlist places, in one transaction.

`cancelSession` takes the studio advisory lock and then the session's row lock, the existing lock order. The studio lock makes
the 200 limit hold under parallel cancels and keeps slot and class type edits from running at the same time. The row lock is
the one booking takes, so a booking lands either before the cancel (and is cancelled with it) or after (and is refused). All
checks are made under the locks. The owner's email goes out after the commit with the existing `sendOwnerEmail`.

Every other write that touches a session gets a check of `cancelledAt`, and every read passes a `cancelled` flag to its page.
Where a session is both cancelled and started, cancelled wins. The other writes are guarded first and the button comes last, so
no step can leave a session half cancelled.

## Changes at a glance

- Data model: `ClassSession.cancelledAt DateTime?`, migration `admin_cancel_session`
- Dependencies: none
- Routes, actions and components:
  - New action: `app/actions/studio/sessions.ts` (`cancelSession`)
  - Changed actions: `app/actions/bookings.ts`, `app/actions/waitlist.ts`, `app/actions/attendance.ts`,
    `app/actions/studio/bookings.ts`, `app/actions/studio/slots.ts`, `app/actions/studio/class-types.ts`.
    `app/actions/dogs.ts` needs no change: it already treats rows by start time, and settling skips cancelled sessions.
  - Changed modules: `lib/bookings/{booking-rules,booking-copy,flash}.ts`, `lib/admin/{studio-rules,studio-locks}.ts`,
    `lib/email/booking-emails.ts`, `lib/waitlist/{settle-session,expire-holds}.ts`, `lib/dal/{admin,bookings,studio}.ts`
  - New components: `components/CancelledBadge.tsx`, `app/book/_components/{AlternativeSessions,CancelledAlert}.tsx`,
    `app/admin/sessions/[id]/_components/{CancelSessionButton,CancelledSessionNotice}.tsx`
  - Changed components: `SessionCard`, `AdminSessionLink`, `AdminNotice`, `BookingPanel`, `HeldSpotPanel`, `BookingSummary`,
    `UpcomingBookings`, `PastBookings`, and the pages `app/timetable`, `app/account`, `app/book/[id]`,
    `app/admin/sessions/[id]`
  - No new routes
- Exceptions to the gate: none. No test file is deleted, and no existing test should need to change.

## Build order

Two rules for every step:

- `npm run checks` type-checks the existing tests, which build some of these types by hand. Where a step says a field is
  **optional** (`cancelled?: boolean`), keep it optional.
- In DAL mapping, test `cancelledAt` for truthiness (`cancelledAt ? ... : ...`), and only add the `cancelled` key to a
  timetable or booking session when it is true: a test compares the signed-in and signed-out objects' keys.

### 1. Data model and migration
Files: `prisma/schema.prisma` (change), `prisma/migrations/<timestamp>_admin_cancel_session/migration.sql` (new, generated)

In `ClassSession`, after `capacity`:

```prisma
  // When the studio cancelled the whole session (admin-cancel-session). Null while it runs. The row is never deleted: the
  // next edit to its slot would generate the session again. Its bookings stay as a record and count as cancelled.
  cancelledAt   DateTime?
```

Update two comments in the same file:
- `Booking`: replace "Cancelling deletes it and its dog rows. There is no cancelled history, so book and cancel loops can't
  grow the table." with "Cancelling it deletes it and its dog rows, so book and cancel loops can't grow the table. When its
  whole session is cancelled it is kept, and is cancelled because ClassSession.cancelledAt is set."
- `WaitlistEntry`: "Rows are deleted when claimed, declined, left or lapsed" becomes "Rows are deleted when claimed, declined,
  left or lapsed, or when the session is cancelled".

Start the databases (`docker compose --env-file .env.local up -d`), then run
`npx prisma migrate dev --name admin_cancel_session` and `npx prisma generate`. The SQL must be one
`ALTER TABLE "ClassSession" ADD COLUMN "cancelledAt" TIMESTAMP(3);`. No index: every query already filters by `demoSessionId`.

Done when: `npx prisma migrate status` is up to date and `npm run checks` passes.

### 2. Rules, messages and the email
Files: `lib/bookings/booking-rules.ts`, `lib/bookings/booking-copy.ts`, `lib/bookings/flash.ts`, `lib/admin/studio-rules.ts`,
`lib/email/booking-emails.ts` (change)

`lib/bookings/booking-rules.ts`:
- Add `export const SESSION_CANCELLED_MESSAGE = "This session has been cancelled.";`
- Add `| { kind: "cancelled" }` to `BookingProblem`.
- `BookingStatus` becomes `"cancelled" | "started" | "no-dogs" | "full" | "open"`. `bookingStatus` takes one more, optional,
  input `cancelled?: boolean` (default `false`) and checks it first: `if (cancelled) return "cancelled";`. Its comment becomes
  "cancelled wins, then started, then no live dogs, then full, else the form".

`lib/bookings/booking-copy.ts`:
- `problemCopy`: `case "cancelled": return { tone: "info", title: SESSION_CANCELLED_MESSAGE };`
- Split the first half of `capacitySummary` into its own function and use it there (the output doesn't change):

  ```ts
  /** "6 dogs", or "6 pairs" when the owner joins. */
  export function capacityLabel(capacity: number, ownerAttends: boolean): string {
  	return ownerAttends ? plural(capacity, "pair", "pairs") : plural(capacity, "dog", "dogs");
  }
  ```

`lib/bookings/flash.ts`: add `z.object({ kind: z.literal("session-cancelled") })` to `flashSchema`, and the case
`return { tone: "info", title: SESSION_CANCELLED_MESSAGE, body: "The studio cancelled it." };`

`lib/admin/studio-rules.ts` (also import `plural` and `sessionContext` from `booking-copy`):

```ts
// Cancelled rows are never deleted, and slot edits can always make new sessions to cancel, so this bounds a demo's rows.
export const MAX_CANCELLED_SESSIONS = 200;

export const SESSION_CANCEL_DONE_MESSAGE = "Session cancelled.";
/** The admin page's notice, and the answer to a stale attempt to change a cancelled session's bookings. */
export const SESSION_WAS_CANCELLED_MESSAGE = "This session was cancelled.";
export const SESSION_ALREADY_CANCELLED_MESSAGE = "This session was already cancelled.";
export const SESSION_CANCEL_STARTED_MESSAGE = "This session has already started, so it can't be cancelled.";
export const SESSION_CANCEL_LIMIT_MESSAGE = "This demo has reached its limit of cancelled sessions.";
export const SESSION_CANCEL_FAILED_MESSAGE = "We could not cancel this session. Try again in a moment.";

/** A session a slot edit must never delete or replace: a booked or waitlisted one, or a cancelled one, even when empty. */
export function keptBySlotEdit(session: {
	cancelledAt: Date | null;
	_count: { bookingDogs: number; waitlistEntries: number };
}): boolean {
	return session.cancelledAt !== null || countsAsBooked(session._count);
}

/** The cancel session dialog. Held dogs count as on the waitlist, and zero counts are left out. */
export function cancelSessionDialogBody(className: string, startsAt: Date, booked: number, waitlisted: number): string {
	const verb = (count: number) => (count === 1 ? "is" : "are");
	const dogs = (count: number) => plural(count, "dog", "dogs");
	let counts = "Nobody is booked.";
	if (booked > 0 && waitlisted > 0) {
		counts = `${dogs(booked)} ${verb(booked)} booked and ${waitlisted} ${verb(waitlisted)} on the waitlist.`;
	} else if (booked > 0) {
		counts = `${dogs(booked)} ${verb(booked)} booked.`;
	} else if (waitlisted > 0) {
		counts = `${dogs(waitlisted)} ${verb(waitlisted)} on the waitlist.`;
	}
	return `${sessionContext(className, startsAt)}. ${counts} This cannot be undone.`;
}
```

`lib/email/booking-emails.ts`:

```ts
/** The studio cancelled a whole session: one email for all of the owner's dogs that were booked, held or waiting in it. */
export function sessionCancelledEmail(input: {
	bookedDogNames: readonly string[];
	waitlistDogNames: readonly string[];
	className: string;
	startsAt: Date;
}): EmailContent {
	const { bookedDogNames, waitlistDogNames, className, startsAt } = input;
	const cancelled = `The studio has cancelled ${className} on ${longDateLabel(londonDateOf(startsAt))} at ${formatLondonTime(startsAt)}`;
	return {
		subject: `Session cancelled: ${sessionContext(className, startsAt)}`,
		paragraphs: [
			"Hello,",
			bookedDogNames.length > 0 ? `${cancelled}, so your booking for ${joinNames(bookedDogNames)} is cancelled.` : `${cancelled}.`,
			...(waitlistDogNames.length > 0
				? [`${joinNames(waitlistDogNames)} ${waitlistDogNames.length > 1 ? "have" : "has"} been taken off the waitlist.`]
				: []),
			"You are welcome to book another session at any time.",
		],
		signOff: STUDIO_SIGN_OFF,
	};
}
```

Done when: `npm run checks` and `npm run test:silent` pass.

### 3. Refuse every other write to a cancelled session
Files: `app/actions/bookings.ts`, `app/actions/waitlist.ts`, `app/actions/studio/bookings.ts`, `app/actions/attendance.ts`,
`lib/waitlist/settle-session.ts`, `lib/waitlist/expire-holds.ts` (change)

In every transaction below, add `cancelledAt: true` to the session `select` that is read **after** `lockSessions`. The new check
goes **directly before** the existing "started" check, so it also runs before `settleSession`: a refusal changes nothing.

- `bookSession`, `joinWaitlist`, `claimSpots`:
  `if (classSession.cancelledAt) return { kind: "refused", problem: { kind: "cancelled" } };`
  In `waitlist.ts`, `SessionRow` gains `cancelledAt: Date | null` and `loadSession` selects it. The existing
  `refuse(outcome.problem, dogIds)` does the rest.
- `declineSpots`: add `{ kind: "cancelled" }` to `DeclineOutcome` and return it. After the transaction, beside the `started`
  branch: `log.warn("Refused decline, session cancelled", { userId: ownerUserId, sessionId });` and
  `return flashToAccount({ kind: "session-cancelled" });`
- `leaveWaitlist`: no change. The entry is gone, so it already answers "not-waiting".
- `cancelBooking`: add `{ kind: "session-cancelled" }` to `CancelOutcome`, return it when
  `booking.classSession.cancelledAt` is set, and add `cancelledAt: null` to the `classSession` filter in `deleteMany`. After the
  transaction, before the success log: `log.warn("Refused cancel, session cancelled by the studio", { userId: ownerUserId, bookingId });`
  and `return flashToAccount({ kind: "session-cancelled" });`. No email.
- `cancelBookingAsStudio`: add `{ kind: "session-cancelled"; sessionId: string }` to `CancelOutcome` and return it the same way.
  Beside the `started` branch: `log.warn("Refused studio cancel, session cancelled", { userId, bookingId });` and
  `return err(SESSION_WAS_CANCELLED_MESSAGE, "CONFLICT");`
- `markAttendance`: select `classSession: { select: { startsAt: true, cancelledAt: true } }`. Before the "not started" check, when
  it is set: `log.warn("Refused attendance, session cancelled", { userId, bookingDogId });` and
  `return err(SESSION_WAS_CANCELLED_MESSAGE, "CONFLICT");`. No lock is needed: a session can only be cancelled before it starts,
  and attendance only opens after.
- `settleSession`: add `cancelledAt: null` to the `findFirst` `where`, and end its comment with "A session that has started or
  been cancelled is left alone: its waitlist is over."
- `expireHolds`: add `cancelledAt: null` to the candidates' `where`.

Done when: `npm run checks` passes, and with a session's `cancelledAt` set by hand (`npm run studio`) pressing Confirm booking
on its page books nothing.

### 4. Slot and class type edits leave cancelled sessions alone
Files: `app/actions/studio/slots.ts`, `app/actions/studio/class-types.ts` (change)

`updateSlot`: add `cancelledAt: true` to the `upcoming` select. Replace the `booked` and `unbookedIds` lines and the delete with:

```ts
// A cancelled session is kept as a booked one is, or this edit would bring it back. Only running ones count as "booked".
const kept = upcoming.filter(keptBySlotEdit);
const bookedKept = kept.filter((session) => session.cancelledAt === null).length;
const replaceableIds = upcoming.filter((session) => !keptBySlotEdit(session)).map((session) => session.id);
// Replaceable sessions have no Booking rows, so nothing references them.
if (replaceableIds.length > 0) await tx.classSession.deleteMany({ where: { id: { in: replaceableIds } } });
```

and the `keptStarts` line with:

```ts
const keptStarts = new Set(kept.map((session) => session.startsAt.getTime()));
```

The message becomes `slotSavedMessage(occurrences.length, bookedKept)`. Extend the comment above `keptStarts` to say cancelled
sessions are skipped too.

`removeSlot`: the same: select `cancelledAt: true`, delete only sessions that aren't `keptBySlotEdit`, and compute `bookedKept` as
above for `slotRemovedMessage`. The `remaining` count stays as it is: it counts cancelled sessions, so the slot is archived.
Remove the `countsAsBooked` import from this file if it is unused.

`createSlot`: no change.

`updateClassType`: add `cancelledAt: null` to the `where` of the `upcoming` query, with the comment "A cancelled session is ignored:
it never blocks a lower capacity, and keeps its own capacity and end." Capacity, duration and settling all work from `upcoming`,
so nothing else changes. `removeClassType`: no change, it counts every session and so archives.

Done when: `npm run checks` and `npm run test:integration:silent` pass.

### 5. The cancel action
Files: `app/actions/studio/sessions.ts` (new), `lib/admin/studio-locks.ts` (comment)

In `lockStudio`'s comment, "studio writes (class types, slots)" becomes "studio writes (class types, slots, cancelling a
session)", and "the caps" becomes "the caps, the cancelled-session limit".

The file starts with `"use server"` and follows `app/actions/studio/bookings.ts`. It imports `BOOKING_SESSION_GONE_MESSAGE` and
`isRecordId` from `booking-rules`, `lockStudio` from `studio-locks`, `lockSessions` from `session-locks`, `WAITLIST_ORDER` from
`waitlist-rules`, `bookSessionPath` from `lib/bookings/links`, and step 2's constants and email.

```ts
// Ids only in logs: a dog's or owner's name is never written.
const log = createLogger("studioSessionActions");

type CancelOutcome =
	| {
			kind: "cancelled";
			className: string;
			startsAt: Date;
			/** The visitor's owner login, when any of its dogs were booked, held or waiting. Null when there is nobody to tell. */
			ownerUserId: string | null;
			bookedDogNames: string[];
			waitlistDogNames: string[];
	  }
	| { kind: "gone" }
	| { kind: "already-cancelled" }
	| { kind: "started" }
	| { kind: "limit" };

/**
 * The admin cancels one upcoming session. Its bookings stay as a record and its waitlist places are deleted. The studio lock
 * holds the limit under parallel cancels and keeps slot edits out; the session lock is the one booking takes.
 */
export async function cancelSession(sessionId: string): Promise<ActionResponse>
```

1. `requireAdmin()` / `isDalError`, then `const { demoSessionId, id: userId } = admin.user;`. If `!isRecordId(sessionId)`:
   `log.warn` and `return err(BOOKING_SESSION_GONE_MESSAGE, "NOT_FOUND")`.
2. In a `try`, `prisma.$transaction(async (tx): Promise<CancelOutcome> => { ... })`:

   ```ts
   await lockStudio(tx, demoSessionId);
   await lockSessions(tx, demoSessionId, [sessionId]);
   // Read after the locks, so a cancel that waited past the start is refused.
   const now = new Date();
   const session = await tx.classSession.findFirst({
   	where: { id: sessionId, demoSessionId },
   	select: {
   		startsAt: true,
   		cancelledAt: true,
   		classType: { select: { name: true } },
   		// The visitor's dogs only: a studio regular has no login, so there is nobody to write to.
   		bookingDogs: {
   			where: { booking: { ownerUserId: { not: null } } },
   			orderBy: [{ dog: { createdAt: "asc" } }, { dog: { id: "asc" } }],
   			select: { dog: { select: { name: true } }, booking: { select: { ownerUserId: true } } },
   		},
   		waitlistEntries: { orderBy: WAITLIST_ORDER, select: { ownerUserId: true, dog: { select: { name: true } } } },
   	},
   });
   if (!session) return { kind: "gone" };
   if (session.cancelledAt) return { kind: "already-cancelled" };
   if (session.startsAt.getTime() <= now.getTime()) return { kind: "started" };
   const cancelled = await tx.classSession.count({ where: { demoSessionId, cancelledAt: { not: null } } });
   if (cancelled >= MAX_CANCELLED_SESSIONS) return { kind: "limit" };
   await tx.classSession.update({ where: { id: sessionId }, data: { cancelledAt: now } });
   // Not settled: nothing is offered on and no hold-ended email is sent. The one email below covers these dogs.
   await tx.waitlistEntry.deleteMany({ where: { classSessionId: sessionId, demoSessionId } });
   return {
   	kind: "cancelled",
   	className: session.classType.name,
   	startsAt: session.startsAt,
   	// A demo has exactly one owner login, so the first row's owner is everyone's.
   	ownerUserId: session.bookingDogs[0]?.booking.ownerUserId ?? session.waitlistEntries[0]?.ownerUserId ?? null,
   	bookedDogNames: session.bookingDogs.map((row) => row.dog.name),
   	waitlistDogNames: session.waitlistEntries.map((entry) => entry.dog.name),
   };
   ```

3. `catch`: `log.error("Failed to cancel a session", { userId, sessionId }, toError(error))` and
   `return err(SESSION_CANCEL_FAILED_MESSAGE, "SERVER")`.
4. If cancelled and `ownerUserId` isn't null, `await sendOwnerEmail({ demoSessionId, ownerUserId: outcome.ownerUserId }, content,
   { sessionId })`, where `content` is `sessionCancelledEmail` with the outcome's names, class and start.
5. Whatever the outcome, revalidate `ADMIN_PATH`, `TIMETABLE_PATH`, `ACCOUNT_PATH`, `adminSessionPath(sessionId)` and
   `bookSessionPath(sessionId)`, so a stale page catches up.
6. Refusals, each with a `log.warn` of the ids and the outcome kind: `gone` is `err(BOOKING_SESSION_GONE_MESSAGE, "NOT_FOUND")`;
   `already-cancelled`, `started` and `limit` are their step 2 message with `"CONFLICT"`. Success:
   `log.info("Cancelled a session", { userId, sessionId })` and `return ok(SESSION_CANCEL_DONE_MESSAGE)`.

Done when: `npm run checks` passes. Nothing calls the action yet.

### 6. Reads
Files: `lib/dal/admin.ts`, `lib/dal/bookings.ts`, `lib/dal/studio.ts` (change)

`lib/dal/admin.ts`, selecting `cancelledAt: true` in both queries:
- `AdminWeekSession` gains `cancelled?: boolean` (optional). `listAdminWeekSessions` maps `cancelled: Boolean(session.cancelledAt)`.
- `AdminSessionDetail` gains `cancelled: boolean`, mapped the same way in `findAdminSession`.

`lib/dal/bookings.ts`:
- `BookingSession` gains `/** The studio cancelled it. */ cancelled?: boolean;` (optional). `findBookingSession` selects
  `cancelledAt` and adds `...(session.cancelledAt ? { cancelled: true } : {})`.
- `listAlternativeSessions`: add `cancelledAt: null` to the `where`.
- `OwnerBooking` gains `/** The studio cancelled its session. */ cancelled: boolean;`. `listOwnerBookings` selects `cancelledAt` on
  the class session and maps `Boolean(row.classSession.cancelledAt)`. The upcoming and past split stays by start time.
- `findSessionIdBySlot`, `listBookingDogOptions` and `listOwnerWaitlist`: no change. A slot link to a cancelled session leads to
  its page and notice, and its waitlist places are deleted.

`lib/dal/studio.ts`: `TimetableSession` gains `cancelled?: boolean` (optional; mention it in the type's comment). In
`listUpcomingSessions`, select `cancelledAt`, destructure it out beside `weeklySlot` so it isn't spread into the result, and add
`...(cancelledAt ? { cancelled: true } : {})`. The signed-out branch and the `where` don't change: cancelled sessions stay on the
timetable.

Done when: `npm run checks`, `npm run test:silent` and `npm run test:integration:silent` pass.

### 7. The Cancelled badge, the timetable card and the admin week card
Files: `components/CancelledBadge.tsx` (new), `components/ui/Badge.tsx` (comment), `app/timetable/_components/SessionCard.tsx`,
`app/timetable/page.tsx`, `app/admin/_components/AdminSessionLink.tsx` (change)

```tsx
import { Badge } from "@/components/ui/Badge";

/** Marks a session the studio cancelled, wherever it is shown. Always the word, never colour alone. */
export function CancelledBadge() {
	return <Badge tone="warning">Cancelled</Badge>;
}
```

Add to `Badge`'s comment that a cancelled session uses warning too.

`SessionCard`: new prop `/** The studio cancelled it: the card says so and has no button. */ cancelled?: boolean` (default `false`).
When set: `<CancelledBadge />` replaces the spots badge ("Owner joins" stays), the card uses the sunken style
(`full || cancelled ? "bg-surface-sunken" : ...`), and no button shows even with a `bookHref`. `app/timetable/page.tsx` passes
`cancelled={session.cancelled}`.

`AdminSessionLink`: when `session.cancelled`, show `<CancelledBadge />` where the Full badge goes and leave out Full, the
"n/n booked" line and the `<progress>`. The Past badge, the link and the past background stay.

Done when: with `cancelledAt` set by hand on an upcoming session, the owner's timetable card says Cancelled with no button, and
the admin week card says Cancelled with no count and still links to the page. `npm run checks` passes.

### 8. My bookings
Files: `app/account/page.tsx`, `app/account/_components/UpcomingBookings.tsx`, `app/account/_components/PastBookings.tsx` (change)

- `UpcomingRow` gains `cancelled?: boolean` (optional); the page passes `cancelled: booking.cancelled`. For a cancelled row, show
  `<CancelledBadge />` in the Class cell after the "Owner joins" badge, and in the Actions cell, instead of the `ConfirmDialog`:

  ```tsx
  <>
  	<span aria-hidden="true" className="text-ink-muted">
  		–
  	</span>
  	<span className="sr-only">None</span>
  </>
  ```

- `PastRow["status"]` becomes `"In progress" | "Finished" | "Cancelled"`. The page passes
  `booking.cancelled ? "Cancelled" : pastStatus(booking.endsAt, now)`. `PastBookings` renders `<CancelledBadge />` for
  `"Cancelled"` and the existing badge otherwise.

Done when: a booking in a cancelled session shows in Upcoming with the badge and no Cancel button, and in Past as Cancelled once
its start has passed. `npm run checks` passes.

### 9. The booking page
Files: `app/book/_components/AlternativeSessions.tsx` (new), `app/book/_components/CancelledAlert.tsx` (new),
`app/book/_components/BookingPanel.tsx`, `app/book/_components/HeldSpotPanel.tsx`, `app/book/_components/BookingSummary.tsx`,
`app/book/[id]/page.tsx` (change)

`AlternativeSessions.tsx`: move the "Other {className} sessions" card out of `BookingPanel`'s full state unchanged. It exports
`type AlternativeSession = { id: string; label: string; context: string }` and
`AlternativeSessions({ className, alternatives }: { className: string; alternatives: AlternativeSession[] })`, which returns `null`
when `alternatives` is empty. `BookingPanel` uses both the component and the type.

`CancelledAlert.tsx`, following `StartedAlert.tsx`:

```tsx
/** "This session has been cancelled.", with the class's other sessions, or the way to the timetable when there are none. */
export function CancelledAlert({
	className,
	alternatives,
	ref,
}: {
	/** The class's name. */
	className: string;
	alternatives: AlternativeSession[];
	ref?: Ref<HTMLDivElement>;
}) {
	return (
		<>
			<AlertBanner ref={ref} focusable tone="info" title={SESSION_CANCELLED_MESSAGE} live={false}>
				{alternatives.length === 0 ? (
					<ButtonLink href={TIMETABLE_PATH} variant="secondary" size="sm">
						View timetable
					</ButtonLink>
				) : null}
			</AlertBanner>
			<AlternativeSessions className={className} alternatives={alternatives} />
		</>
	);
}
```

`BookingPanel`: work out `view` with cancelled first: it is `"cancelled"` when `status`, `bookProblem?.kind` or
`joinProblem?.kind` is `"cancelled"`, else as today. Before the started line:
`if (view === "cancelled") return <CancelledAlert ref={alertRef} className={className} alternatives={alternatives} />;`.
The existing effects then move focus to it after a refused booking or join. The `alternatives` comment becomes "For the full and
cancelled states: other sessions of this class with spots."

`HeldSpotPanel`: two new **optional** props, `className = ""` and `alternatives = []` (`AlternativeSession[]`), commented "For the
cancelled state, when a claim finds the session cancelled." Before the started check on `claimState`:
`if (problemOf(claimState)?.kind === "cancelled") return <CancelledAlert ref={alertRef} className={className} alternatives={alternatives} />;`.
It leaves out `children` on purpose, or the notice would show twice.

`BookingSummary`: when `session.cancelled`, `<CancelledBadge />` replaces the spots badge, and Capacity reads
`capacityLabel(session.capacity, session.classType.ownerAttends)`, without spots left.

`app/book/[id]/page.tsx`:
- Pass `cancelled: session.cancelled` to `bookingStatus`.
- Load the alternatives when the status is `"full"` or `"cancelled"`.
- Add `const over = status === "started" || status === "cancelled";` and use it in place of the three `status === "started"` /
  `status !== "started"` tests around the holds, so a cancelled session never shows a hold or "Your other dogs".
- Build the mapped alternatives once as a `const` and pass it to both panels, with `className={session.classType.name}` to
  `HeldSpotPanel`.

Done when: a cancelled session's booking link shows the summary marked Cancelled, the notice and up to three other sessions (or
the timetable button), and no form. Pressing Confirm booking, Join waitlist or Claim spot on a page loaded before the session was
cancelled shows the same notice, once, with focus on it. `npm run checks` and `npm run test:silent` pass.

### 10. The admin session page
Files: `app/admin/_components/AdminNotice.tsx`, `app/admin/sessions/[id]/page.tsx` (change),
`app/admin/sessions/[id]/_components/CancelSessionButton.tsx` (new)

The button is in the header but its result shows below it, so the provider must wrap both. `AdminNotice.tsx`:
- Add `const CurrentNoticeContext = createContext<Notice | null>(null);`
- Move the banner markup, `bannerRef` and the focus effect, unchanged, into `export function AdminNoticeArea()`, which reads the
  notice from that context and returns `null` when there is none (after its hooks).
- `AdminNoticeProvider({ children, placed = false }: { children: ReactNode; placed?: boolean })` renders:

  ```tsx
  <NoticeContext value={show}>
  	<CurrentNoticeContext value={notice}>
  		{placed ? null : <AdminNoticeArea />}
  		{children}
  	</CurrentNoticeContext>
  </NoticeContext>
  ```

  Comment on `placed`: "The page puts AdminNoticeArea where the notice belongs, because a button outside that area shows one."

The classes page keeps using the provider as it does now.

`CancelSessionButton.tsx`: a client component on the pattern of `CancelBookingButton`, props
`{ sessionId: string; dialogBody: string }`: `triggerLabel` "Cancel session" ("Cancelling…" while pending),
`triggerVariant="danger-quiet"`, `triggerSize="sm"`, `triggerPending`, title "Cancel this session?", confirm "Cancel session",
cancel "Keep session". `onConfirm` calls `cancelSession(sessionId)` in the transition, then
`showNotice(result.ok ? "success" : "error", result.message, { focus: true })`.

`page.tsx`:
- Replace the outer fragment with `<AdminNoticeProvider placed>` and drop the inner provider. The provider must stay in the same
  place whether or not the session is cancelled, or the message is lost when the page re-renders. The body `div` starts with
  `<AdminNoticeArea />`.
- `const { cancelled } = session;`. `showWaitlist` also needs `!cancelled`.
- `AdminHeader`'s children become one `<div className="flex flex-wrap items-center gap-x-8 gap-y-4">` holding the `<dl>` and, when
  `!started && !cancelled`, the `CancelSessionButton`, with `dialogBody` from
  `cancelSessionDialogBody(session.className, session.startsAt, session.attendees.length, session.waitlist.length)`. At 375px the
  button wraps under the counts.
- In the `<dl>`, Held shows only when `!started && !cancelled`, and Present only when `!cancelled`.
- After `<AdminNoticeArea />`, when cancelled:
  `<AlertBanner tone="info" title={SESSION_WAS_CANCELLED_MESSAGE} live={false} className="mb-6" />`.
  Step 12 moves this banner into a component that hides it while the success message shows.
- With attendees and cancelled: no attendance hint, and no Attendance or Actions column or cell, so the table is Owner, Dog, Breed
  and Notes. Add `const canCancelBookings = !started && !cancelled;` and use it for the hint, the Actions column and its cell.
- With no attendees the existing "No attendees" state shows under the notice.

Done when: on an upcoming session, Cancel session opens the dialog with the right counts, Keep session closes it, and confirming
shows "Session cancelled." with focus, then the read-only page. The owner's inbox has one email. Cancelling a booking and marking
attendance on other sessions still show their notices. `npm run checks`, `npm run test:silent` and
`npm run test:integration:silent` pass.

### 11. Docs
Files: `docs/data-model.md`, `docs/engineering-conventions.md` (change)

`docs/data-model.md`:
- `ClassSession`: add `cancelledAt` (null while it runs; a cancelled row is kept, never deleted).
- A new "### Cancelled sessions" section after Waitlist: what the cancel writes and deletes, that a booking is cancelled when its
  session is, that every other write refuses, the locks, the 200 limit and why, and the one email to the owner login.
- Admin edits: slot edits keep cancelled sessions and skip their start; class type edits ignore them; the flashes don't count
  them; a slot is archived while one remains. Writes in `app/actions/studio/` now include cancelling sessions and bookings.
- Bookings: "Cancelling (by the owner or the studio) deletes the booking" is about a single booking; say so.
- Waitlist: entries are also deleted when the session is cancelled.

`docs/engineering-conventions.md`, one bullet: "**A cancelled session (`cancelledAt`) keeps its bookings:** any new code that counts,
lists or changes a session's bookings must check it, under the session lock when it writes."

Done when: both files match the code.

### 12. One banner right after cancelling (feedback.md request 5)
Files: `app/admin/_components/AdminNotice.tsx` (change),
`app/admin/sessions/[id]/_components/CancelledSessionNotice.tsx` (new), `app/admin/sessions/[id]/page.tsx` (change)

Right after a cancel, "Session cancelled." and "This session was cancelled." stack. The second one hides while the first shows. The
notice is client state in `AdminNoticeProvider`, so the banner becomes a small client component that reads it. The state is lost
on a reload, so the banner shows again then without any extra work.

`AdminNotice.tsx`: add at the end of the file. Nothing else in it changes.

```tsx
/** The notice showing now, for content that depends on it. Null when there is none. */
export function useCurrentAdminNotice(): Notice | null {
	return useContext(CurrentNoticeContext);
}
```

`CancelledSessionNotice.tsx`:

```tsx
"use client";

import { useCurrentAdminNotice } from "@/app/admin/_components/AdminNotice";
import { AlertBanner } from "@/components/ui/AlertBanner";
import { SESSION_CANCEL_DONE_MESSAGE, SESSION_WAS_CANCELLED_MESSAGE } from "@/lib/admin/studio-rules";

/**
 * Says the session was cancelled, except right after the admin cancels it: "Session cancelled." already says so then. Any other
 * notice, such as a refusal, shows together with this one.
 */
export function CancelledSessionNotice() {
	const notice = useCurrentAdminNotice();
	if (notice?.tone === "success" && notice.message === SESSION_CANCEL_DONE_MESSAGE) return null;
	return <AlertBanner tone="info" title={SESSION_WAS_CANCELLED_MESSAGE} live={false} className="mb-6" />;
}
```

`page.tsx`: the banner line after `<AdminNoticeArea />` becomes `{cancelled ? <CancelledSessionNotice /> : null}`. Remove the
`AlertBanner` and `SESSION_WAS_CANCELLED_MESSAGE` imports, which are then unused. `AdminNoticeArea` stays where it is, so the
success message keeps its focus.

`__tests__/a11y/admin.spec.ts` expects "This session was cancelled." right after the cancel, which is no longer true. Don't edit it:
add a `tests needed` line to `log.md` naming that file and this step.

Done when: cancelling a session shows only "Session cancelled.", with focus, above the read-only page; reloading shows only "This
session was cancelled."; and cancelling a session already cancelled in another tab shows the "already cancelled" error with the
banner below it. `npm run checks`, `npm run test:silent` and `npm run test:integration:silent` pass.

## Behaviour the tests must cover

**The cancel (integration)**
- Sets `cancelledAt`, keeps every booking and dog row, deletes waiting and held places, offers nothing on.
- Works on a full, empty and waitlisted session, and on one kept from an archived slot.
- Refused with its own message, changing nothing: started, already cancelled, the 201st. An unknown id, a non-id and another demo's
  id all look missing. A database failure returns the failed message, cancels nothing and sends nothing.
- Owners, signed-out visitors and other demos' admins can't cancel. A missing or owner session is stopped before any Prisma call.
- Races: a booking racing the cancel is either in the cancelled session or refused; two cancels at once send one email; with 199
  cancelled, two parallel cancels of different sessions end at 200.

**Emails**
- One email for booked, held and waiting dogs together, across several bookings; the exact wording for booked only, waiting only,
  both, and one or several waitlist dogs ("has" / "have").
- None when only regulars were booked, or the session was empty. No hold-ended or spot-held email.
- A failed send leaves the session cancelled and returns success.

**Afterwards**
- Book, join, claim and decline are refused with "This session has been cancelled." and change nothing. The owner's Cancel is refused
  with the flash, keeps the booking and sends no email. The studio's single cancel and attendance are refused, attendance also once
  the start time has passed.
- The hold job ignores the session.
- Removing a dog deletes its row in an upcoming cancelled session and keeps it in a past one (the dog is then soft-deleted).

**Slot and class type edits**
- A cancelled session, booked or empty, survives a slot edit unchanged and isn't regenerated at the same start. Moving the slot makes
  a new bookable session at the new time on that date. Removing the slot archives it while only a cancelled session remains.
- The flashes count running booked sessions only.
- A capacity below a cancelled session's booked dogs is accepted when no running session blocks it, and is still refused when one
  does. The cancelled session's capacity and end don't change. A new class name shows on it.

**Reads and pages**
- Timetable card: Cancelled in place of spots, no button. Signed out, nothing changes. Admin week card: Cancelled, no count, meter
  or Full, still a link.
- Admin session page: button only on an upcoming running session; the dialog wording for each mix of counts, singular and plural;
  the cancelled page with and without attendees; the result takes focus. The notice still works on the classes page.
- Right after the cancel only "Session cancelled." shows, not "This session was cancelled."; after a reload the second shows and the
  first doesn't. The second also shows beside an error notice, and beside a success notice about something else (a booking).
- My bookings: Cancelled badge without a button in Upcoming, "Cancelled" in Past after the start, nothing left in the Waitlist table.
- Booking page: summary, notice and up to three others with spots, never a cancelled one; the timetable link when there are none; no
  form. A session both cancelled and started shows as cancelled. A signed-out slot link to a cancelled session leads to its notice.
- Accessibility check (375px and desktop): the open dialog, the cancelled admin page, the week view, the timetable, My bookings and
  the booking page of a cancelled session.

## Out of scope

Cancelling several sessions or a slot's whole run, reinstating a cancelled session, and a reason for cancelling.

## Assumptions

- A session that is both cancelled and started is treated as cancelled everywhere.
- The Cancelled badge uses the amber `warning` tone, so it stands apart from the grey Full and Past badges.
- The booking page's summary drops "spots left" for a cancelled session, as spots there mean nothing.
- An unknown session id answers "This session is no longer on the timetable.", the existing message for a missing session.
- The flash for a refused Cancel or Decline is "This session has been cancelled." followed by "The studio cancelled it."
- A stale single-booking cancel or attendance mark by the admin answers "This session was cancelled."
- "The success message" that hides the "This session was cancelled." banner is "Session cancelled." only. A booking cancelled just
  before another tab cancels the session leaves its own success message, and the banner still shows with that one.
- A hold past its deadline that the job hasn't ended yet still counts as on the waitlist, in the dialog and the email.
