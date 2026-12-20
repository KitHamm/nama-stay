# Class booking: plan

## Approach

Bookings are two new models scoped like everything else: `Booking` (one owner's, or one studio regular's, booking of a
class session) and `BookingDog` (one row per dog). `BookingDog` repeats the booking's `classSessionId`, so the database
holds "a dog is in a session at most once, across all bookings" with a unique index. That is the second guard behind
the booking transaction, which locks the session row (`SELECT ... FOR UPDATE`) and the chosen dog rows, re-checks
ownership, liveness, start time, already-booked dogs and spots left, and inserts only when every dog fits. Cancelling
deletes the booking (its dog rows cascade), so there is no cancelled history to grow.

Spots left is one count everywhere: capacity minus `BookingDog` rows. The studio DAL adds it (and the slot slug) to each
timetable session. Signed out, the same number comes from the template's fill plan in code
(`capacity - (capacity - targetSpotsLeft)`), with no database read. Demo creation, in its existing transaction, creates
the twelve regulars' dogs and books them into every session of each slot until spots left equals the slot's
`targetSpotsLeft`, so a fresh demo and the signed-out timetable show the same numbers.

The booking page is `/book/[id]` (signed in, by session id). Signed out, a card's Book goes straight to
`/sign-in?need=owner&next=/book?slot=<slug>&at=<ISO>`. `/book` resolves that pair inside the visitor's own demo and
redirects to `/book/<id>`. `/book` is deliberately **not** added to `requiredRole` in `lib/auth/landing.ts`: if it were,
`safeNextPath` would drop the return path for an admin and send them to `/admin`. Left out, an admin who signs in
returns to `/book?...`, whose `requireOwnerPage` sends them to the owner-page notice, as the description asks. Every
booking page gates with `requireOwnerPage` itself (the DAL is the boundary; the proxy is only a safety net). After
creating a demo, the credentials view's continue button follows a safe owner `next` instead of always `/account`.

The booking form is one client component, `BookingPanel`, with `useActionState` and the server action passed straight
to `<form action>`, so it works without JavaScript. The panel keeps the selection in state, and its checkboxes are
uncontrolled with `defaultChecked` following that state: React resets a form after its action, and a reset restores
each box to its default, so the current selection survives every failure (a controlled box whose `checked` prop did not
change is left unticked by the reset). The action returns the selected ids, so a no-JS re-render ticks them too. Failures that change the page
(full, started, a dog booked in another tab) call `revalidatePath` on the booking page, so the action's response
re-renders it with the current state and the panel shows the matching alert and focuses it. Success sets a flash cookie
and redirects to My bookings, the dog flash pattern. My bookings replaces `/account`'s content: an upcoming table whose
Cancel buttons open the existing `ConfirmDialog`, and a past table. Tables are a new shared `DataTable` that stacks
into labelled cards below `md`, as the design does.

Removing a dog now runs in a transaction: its rows on upcoming bookings are deleted, bookings left with no dogs are
deleted, then the dog is soft-deleted if past rows still reference it, or deleted outright.

Existing tests are type-checked by `npm run checks`, so every type change keeps them compiling: new props are optional
(`SessionCard`'s `bookHref`, `ConfirmDialog`'s `triggerContext`/`triggerSize`, `DemoCredentials`' `continueHref`) and
`UpcomingSession` keeps its fields, with the timetable's extra fields on a new `TimetableSession`.

## Changes at a glance

- Data model: new `Booking` and `BookingDog` models, back-relations on `DemoSession`, `User`, `ClassSession` and
  `Dog`; migration `class_booking`. `docs/data-model.md` gains a Bookings section. Template regulars gain `ageYears`
  and `avatar` (the Dog model requires both).
- Dependencies: none
- Routes, actions and components:
    - new routes: `app/book/page.tsx` (slot and start link), `app/book/[id]/page.tsx`, `app/account/error.tsx`
    - changed routes: `app/account/page.tsx` (My bookings), `app/account/layout.tsx` (live region),
      `app/timetable/page.tsx` (real spots, Book links)
    - new route components: `app/book/_components/BookPageFrame.tsx`, `BookingSummary.tsx`, `BookingPanel.tsx`,
      `DogCheckbox.tsx`; `app/account/_components/BookingFlash.tsx`, `UpcomingBookings.tsx`, `PastBookings.tsx`,
      `BookingDogs.tsx`
    - new actions: `app/actions/bookings.ts` (`bookSession`, `cancelBooking`)
    - changed actions: `app/actions/dogs.ts` (`removeDog`)
    - new lib: `lib/studio/fill-plan.ts`, `lib/bookings/booking-rules.ts`, `lib/bookings/booking-copy.ts`,
      `lib/bookings/links.ts`, `lib/bookings/flash.ts`, `lib/dal/bookings.ts`
    - new shared component: `components/ui/DataTable.tsx`
    - changed: `prisma/schema.prisma`, `lib/studio/template.ts`, `lib/studio/clone-template.ts`,
      `lib/demo/create-demo-session.ts`, `lib/dal/studio.ts`, `lib/dal/dogs.ts` (exports its select),
      `lib/studio/timetable.ts` (long date label), `lib/auth/landing.ts` (comment only),
      `app/timetable/_components/SessionCard.tsx`, `app/sign-in/_components/SignInPanel.tsx`,
      `app/sign-in/_components/DemoCredentials.tsx`, `components/ui/ConfirmDialog.tsx`,
      `components/ui/button-classes.ts`, `components/ui/icons.tsx`, `app/globals.css`, `docs/data-model.md`
- Exceptions to the gate: none. No code is removed, so no test file is deleted.

## Build order

### 1. Booking models and migration

Files: `prisma/schema.prisma` (change), `prisma/migrations/<timestamp>_class_booking/migration.sql` (new, generated),
`docs/data-model.md` (change)

Add after the `Dog` model:

```prisma
// One booking of a class session for one or more dogs: a visitor's owner login's, or a studio regular's (no login).
// Cancelling deletes it and its dog rows. There is no cancelled history, so book and cancel loops can't grow the table.
model Booking {
  id             String       @id @default(cuid())
  demoSessionId  String
  demoSession    DemoSession  @relation(fields: [demoSessionId], references: [id], onDelete: Cascade)
  // NoAction, like WeeklySlot's relations: deleting a booked session fails (admin-timetable decides what happens to it),
  // while deleting the demo session, which cascades to both in one statement, succeeds.
  classSessionId String
  classSession   ClassSession @relation(fields: [classSessionId], references: [id], onDelete: NoAction)
  // The owner login that booked. Null for a studio regular's booking.
  ownerUserId    String?
  ownerUser      User?        @relation(fields: [ownerUserId], references: [id], onDelete: Cascade)
  createdAt      DateTime     @default(now())
  dogs           BookingDog[]

  // My bookings: one owner's bookings in one demo session. Its leading column also serves as the demoSessionId index.
  @@index([demoSessionId, ownerUserId])
  @@index([classSessionId])
  @@index([ownerUserId])
}

// One dog on a booking. classSessionId repeats the booking's session so the database itself holds "a dog is in a
// session at most once, across all bookings": the unique below is the second guard behind the booking transaction.
model BookingDog {
  id             String       @id @default(cuid())
  demoSessionId  String
  demoSession    DemoSession  @relation(fields: [demoSessionId], references: [id], onDelete: Cascade)
  bookingId      String
  booking        Booking      @relation(fields: [bookingId], references: [id], onDelete: Cascade)
  classSessionId String
  classSession   ClassSession @relation(fields: [classSessionId], references: [id], onDelete: NoAction)
  // NoAction: a dog its bookings reference is never deleted. Removing it deletes its upcoming rows, then soft-deletes it
  // if past rows remain (app/actions/dogs.ts).
  dogId          String
  dog            Dog          @relation(fields: [dogId], references: [id], onDelete: NoAction)

  @@unique([classSessionId, dogId])
  @@index([demoSessionId])
  @@index([bookingId])
  @@index([dogId])
}
```

Back-relations: `DemoSession` gets `bookings Booking[]` and `bookingDogs BookingDog[]`; `User` gets
`bookings Booking[]`; `ClassSession` gets `bookings Booking[]` and `bookingDogs BookingDog[]`; `Dog` gets
`bookingDogs BookingDog[]`. Update the `Dog.removedAt` comment to say bookings now exist ("Set instead of deleting when
past bookings reference the dog"). Run `npx prisma format`, then
`docker compose --env-file .env.local up -d` (if not running) and `npm run migrate -- --name class_booking`.

`docs/data-model.md`: add a `### Bookings` section after `### Dogs`:

- **`Booking`**: a demo session, a class session, the owner login (null for a studio regular's booking) and a created
  time. **`BookingDog`**: one row per dog, carrying the session too, unique on (session, dog), so a dog is in a session
  at most once across all bookings.
- Booking runs in one transaction that locks the session row and the chosen dogs, re-checks each dog is the owner's
  live dog, the session hasn't started, no dog is already in it and every dog fits; otherwise nothing is booked.
- Spots left everywhere is capacity minus `BookingDog` rows.
- Cancelling deletes the booking and its dog rows. Booking and cancelling close when the session starts.
- Every new demo session gets the template's twelve regulars' dogs (`ownerName`, no login) and their bookings: every
  session of a slot is filled until its spots left equals the slot's `targetSpotsLeft` (`lib/studio/fill-plan.ts`).
  Signed out, the timetable computes the same numbers from the template without a database read.
- Removing a dog deletes its upcoming rows (and any booking left empty), then soft-deletes it if past rows still
  reference it, otherwise deletes it.

And in `### Dogs`, change "Removing a dog deletes it, unless bookings reference it (class-booking): ..." to "Removing a
dog deletes it, unless past bookings reference it: then `removedAt` is set and every owner read and write skips it."

Done when: the migration applies, `npx prisma generate` has run, and `npm run checks` passes.

### 2. Regulars and the fill plan in every new demo

Files: `lib/studio/template.ts` (change), `lib/studio/fill-plan.ts` (new), `lib/studio/clone-template.ts` (change),
`lib/demo/create-demo-session.ts` (change)

`lib/studio/template.ts`: `TemplateRegular` becomes
`{ ownerName: string; dog: { name: string; breed: string; ageYears: number; notes: string | null; avatar: number } }`
(comment: "The Dog model's field names"). Add `ageYears` and `avatar` to each regular, in order: Mochi 3/1, Gus 9/2,
Pepper 5/5, Otto 7/4, Luna 2/6, Bramble 4/0, Juno 6/3, Moss 11/2, Kiki 8/7, Wren 3/5, Basil 5/1, Nell 4/6
(age/avatar).

`lib/studio/fill-plan.ts` (pure, no Prisma):

```ts
/** Dogs the regulars book into every session of a slot: capacity minus the slot's targetSpotsLeft, never below 0. */
export function fillCount(capacity: number, targetSpotsLeft: number): number {
	return Math.max(0, capacity - targetSpotsLeft);
}

/**
 * Which regulars (indexes into STUDIO_TEMPLATE.regulars) book into each session of the slot at `slotIndex`: `count`
 * of them, starting at the slot's own index and wrapping, so every slot has its own familiar faces. Throws when the
 * template has fewer regulars than a slot needs, so a broken template fails demo creation loudly.
 */
export function regularsForSlot(slotIndex: number, count: number, regularCount: number): number[] {
	if (count > regularCount) throw new Error(`The fill plan needs ${count} regulars but the template has ${regularCount}`);
	return Array.from({ length: count }, (_, i) => (slotIndex + i) % regularCount);
}
```

`lib/studio/clone-template.ts`: add `import { randomUUID } from "node:crypto";` and
`import { fillCount, regularsForSlot } from "@/lib/studio/fill-plan";`, leave `cloneStudioTemplate` and
`createStarterDogs` unchanged, and add:

```ts
type RegularsDb = Pick<typeof prisma, "dog" | "classSession" | "booking" | "bookingDog">;

/**
 * Creates the template's studio regulars' dogs (no logins: ownerName instead) and books them into every session of
 * the demo to the fill plan. Runs in createDemoSession's transaction, after the studio clone, so the sessions exist.
 * Booking ids are made here because createManyAndReturn doesn't promise insert order, and each booking needs its dog row.
 */
export async function createRegularsAndBookings(db: RegularsDb, demoSessionId: string, now: Date): Promise<void> {
	const dogs = await db.dog.createManyAndReturn({
		data: STUDIO_TEMPLATE.regulars.map((regular, index) => ({
			...regular.dog,
			ownerName: regular.ownerName,
			demoSessionId,
			createdAt: new Date(now.getTime() + index),
		})),
		select: { id: true, ownerName: true },
	});
	// Matched back by owner name (unique among the regulars), not position, for the same reason as idsBySlug.
	const dogIdByOwner = new Map(dogs.map((dog) => [dog.ownerName, dog.id]));
	const regularDogIds = STUDIO_TEMPLATE.regulars.map((regular) => {
		const id = dogIdByOwner.get(regular.ownerName);
		if (!id) throw new Error(`Regulars clone has no dog for ${regular.ownerName}`);
		return id;
	});
	const slotIndexBySlug = new Map(STUDIO_TEMPLATE.weeklySlots.map((slot, index) => [slot.slug, index]));
	const sessions = await db.classSession.findMany({
		where: { demoSessionId },
		select: { id: true, capacity: true, weeklySlot: { select: { slug: true } } },
	});
	const bookings: { id: string; demoSessionId: string; classSessionId: string; createdAt: Date }[] = [];
	const bookingDogs: { demoSessionId: string; bookingId: string; classSessionId: string; dogId: string }[] = [];
	for (const session of sessions) {
		const slotIndex = slotIndexBySlug.get(session.weeklySlot.slug);
		if (slotIndex === undefined) throw new Error(`Regulars clone has no template slot ${session.weeklySlot.slug}`);
		const count = fillCount(session.capacity, STUDIO_TEMPLATE.weeklySlots[slotIndex].targetSpotsLeft);
		for (const regular of regularsForSlot(slotIndex, count, regularDogIds.length)) {
			const bookingId = randomUUID();
			bookings.push({ id: bookingId, demoSessionId, classSessionId: session.id, createdAt: now });
			bookingDogs.push({ demoSessionId, bookingId, classSessionId: session.id, dogId: regularDogIds[regular] });
		}
	}
	await db.booking.createMany({ data: bookings });
	await db.bookingDog.createMany({ data: bookingDogs });
}
```

`lib/demo/create-demo-session.ts`: import `createRegularsAndBookings` and call it after `createStarterDogs`:
`await createRegularsAndBookings(tx, demoSession.id, now);` with the comment "The studio regulars and their bookings,
so a fresh timetable shows the fill plan." Update the function's doc comment (it repeats "Its studio is copied..."
twice): one sentence saying the studio, the owner's starter dogs and the regulars' bookings are created in the same
transaction.

Done when: `npm run checks` passes, and a demo created with `npm run dev` and `/sign-in` has 12 dogs with
`ownerName` set and every session's `BookingDog` count equal to its capacity minus its slot's `targetSpotsLeft`
(check with `npm run studio`).

### 3. Booking rules, copy, links and flash

Files: `lib/studio/timetable.ts` (change), `lib/bookings/booking-rules.ts` (new), `lib/bookings/booking-copy.ts` (new),
`lib/bookings/links.ts` (new), `lib/bookings/flash.ts` (new), `lib/dal/dogs.ts` (change)

All pure (no Prisma, no `server-only`), so client components may import them.

`lib/studio/timetable.ts`: add `const MONTH_LONG = ["January", ..., "December"];` and

```ts
/** The weekday, day and full month of `date` ("Sunday 20 December"). */
export function longDateLabel(date: CalendarDate): string {
	return `${WEEKDAY_NAMES[dayOfWeek(date)]} ${date.day} ${MONTH_LONG[date.month - 1]}`;
}
```

`lib/dal/dogs.ts`: export `OWNER_DOG_SELECT` (add `export`, nothing else changes).

`lib/bookings/booking-rules.ts`:

```ts
// The booking rules and user-facing strings, in one place so the form, the actions and the pages say the same thing.

// cuids are 25 characters and the regulars' booking ids are UUIDs (36). Anything longer can't be an id.
export const MAX_RECORD_ID_LENGTH = 64;

export function isRecordId(value: unknown): value is string {
	return typeof value === "string" && value.length > 0 && value.length <= MAX_RECORD_ID_LENGTH;
}

export const BOOKING_SAVE_FAILED_MESSAGE = "We could not save your booking. Try again in a moment.";
export const BOOKING_CANCEL_FAILED_MESSAGE = "We could not cancel your booking. Try again in a moment.";
export const BOOKING_SESSION_GONE_MESSAGE = "This session is no longer on the timetable.";

/** Why a booking was refused. The form shows each with its own alert (problemCopy). */
export type BookingProblem =
	| { kind: "no-dogs" }
	| { kind: "too-many"; requested: number; spotsLeft: number }
	| { kind: "unbookable" }
	| { kind: "full" }
	| { kind: "started" };

/** What bookSession returns with a refusal: the problem and the dog ids that were selected, so a re-render keeps them. */
export type BookingProblemPayload = { problem: BookingProblem; selected: string[] };

/** The page's state for a session: started wins, then no live dogs, then full, else the form. */
export type BookingStatus = "started" | "no-dogs" | "full" | "open";

export function bookingStatus({ startsAt, spotsLeft, dogCount, now }: { startsAt: Date; spotsLeft: number; dogCount: number; now: Date }): BookingStatus {
	if (startsAt.getTime() <= now.getTime()) return "started";
	if (dogCount === 0) return "no-dogs";
	if (spotsLeft <= 0) return "full";
	return "open";
}

/** "In progress" from start to end, then "Finished". */
export function pastStatus(endsAt: Date, now: Date): "In progress" | "Finished" {
	return now.getTime() < endsAt.getTime() ? "In progress" : "Finished";
}
```

`lib/bookings/booking-copy.ts` (imports `formatLondonTime`, `londonDateOf` from `@/lib/dates/london-time`,
`longDateLabel`, `shortDateLabel` from `@/lib/studio/timetable`, `BookingProblem` from booking-rules):

```ts
export function plural(count: number, one: string, many: string): string  // "1 spot", "3 spots"
export function joinNames(names: readonly string[]): string               // "Biscuit", "Biscuit and Juniper", "A, B and C"
/** "Doga, Sun 20 Dec at 10:00": screen-reader context for buttons, and the dialog's and cancel flash's wording. */
export function sessionContext(className: string, startsAt: Date): string
/** "Sunday 20 December, 10:00 to 11:00" (booking page summary). */
export function longWhenLabel(startsAt: Date, endsAt: Date): string
/** "Sun 20 Dec, 10:00 to 11:00" (My bookings tables). */
export function shortWhenLabel(startsAt: Date, endsAt: Date): string
/** "Sun 20 Dec, 10:00" (the full state's other sessions). */
export function dayTimeLabel(startsAt: Date): string
/** "6 dogs, 2 spots left", or "6 pairs, 2 spots left" when the owner joins. */
export function capacitySummary(capacity: number, spotsLeft: number, ownerAttends: boolean): string

/** The hint under the dog checklist for `selected` dogs. */
export type CapacityHint = { kind: "hint"; text: string } | { kind: "warning"; title: string; body: string };
export function capacityHint(spotsLeft: number, selected: number): CapacityHint
//   selected 0:            hint `${plural(left, "spot", "spots")} left. Choose the dogs who are coming.`
//   selected > spotsLeft:  warning `Not enough spots for ${selected} dogs.` /
//                          `This session has ${plural(left, "spot", "spots")} left. Remove ${plural(selected - left, "dog", "dogs")} from your selection, or choose another session.`
//   otherwise:             hint `${plural(selected, "spot", "spots")} of ${left} will be used. ${left - selected} left after your booking.`

/** The alert for a refused booking. */
export function problemCopy(problem: BookingProblem): { tone: "error" | "info"; title: string; body?: string }
//   no-dogs:    error "Choose at least one dog." / "Select the dogs who are coming to this session."
//   too-many:   error `We cannot book ${requested} dogs.` /
//               `There ${left === 1 ? "is" : "are"} only ${plural(left, "spot", "spots")} left. Remove ${plural(requested - left, "dog", "dogs")} from your selection or choose another session.`
//   unbookable: error "Some of these dogs can no longer be booked into this session." (no body)
//   full:       error "This session is full." / "There are no spots left. Another time may suit you."
//   started:    info "This session has already started." / "Choose a later session from the timetable."

/** The cancel dialog's body. */
export function cancelDialogBody(className: string, startsAt: Date, dogNames: readonly string[]): string
//   `${sessionContext(className, startsAt)}, for ${joinNames(dogNames)}. The ${dogNames.length > 1 ? "places" : "place"} will be released. This cannot be undone, but you can book again if spots remain.`
```

Every date goes through `londonDateOf` and `formatLondonTime`, never local getters.

`lib/bookings/links.ts` (imports `signInPath` from `@/lib/auth/landing`, `STUDIO_TEMPLATE` from
`@/lib/studio/template`):

```ts
export const BOOK_PATH = "/book";

export function bookSessionPath(sessionId: string): string {
	return `${BOOK_PATH}/${encodeURIComponent(sessionId)}`;
}

/** The signed-out link target: template sessions have no database id, so the slot and start identify them. */
export function bookSlotPath(slotSlug: string, startsAt: Date): string {
	return `${BOOK_PATH}?${new URLSearchParams({ slot: slotSlug, at: startsAt.toISOString() })}`;
}

/** Where a timetable card's Book goes: the session by id when signed in, otherwise sign-in and back to the slot link. */
export function bookHref(session: { id: string; slotSlug: string; startsAt: Date }, signedIn: boolean): string {
	return signedIn ? bookSessionPath(session.id) : signInPath("OWNER", bookSlotPath(session.slotSlug, session.startsAt));
}

/**
 * The slot link's pair, or null when either part is missing, repeated, an unknown slot slug, or not exactly the
 * instant format bookSlotPath writes (toISOString), so only links the timetable made resolve.
 */
export function parseSlotLink(slot: unknown, at: unknown): { slotSlug: string; startsAt: Date } | null {
	if (typeof slot !== "string" || typeof at !== "string") return null;
	if (!STUDIO_TEMPLATE.weeklySlots.some((s) => s.slug === slot)) return null;
	const startsAt = new Date(at);
	if (Number.isNaN(startsAt.getTime()) || startsAt.toISOString() !== at) return null;
	return { slotSlug: slot, startsAt };
}
```

`lib/bookings/flash.ts` (the dog flash's pattern, with a Zod-checked payload because the cookie is client-writable):

```ts
export const BOOKING_FLASH_COOKIE = "booking-flash";
export const BOOKING_FLASH_PATH = "/account";
export const BOOKING_FLASH_MAX_AGE_SECONDS = 60;
const CLASS_NAME_MAX = 100;

const flashSchema = z.discriminatedUnion("kind", [
	z.object({ kind: z.literal("booked"), dogs: z.array(z.string().min(1).max(DOG_NAME_MAX)).min(1).max(MAX_DOGS), className: z.string().min(1).max(CLASS_NAME_MAX), startsAt: z.iso.datetime() }),
	z.object({ kind: z.literal("cancelled"), className: z.string().min(1).max(CLASS_NAME_MAX), startsAt: z.iso.datetime() }),
	z.object({ kind: z.literal("already-cancelled") }),
	z.object({ kind: z.literal("started") }),
]);
export type BookingFlash = z.infer<typeof flashSchema>;
export type BookingFlashMessage = { tone: "success" | "info"; title: string; body?: string };

export function encodeBookingFlash(flash: BookingFlash): string  // JSON.stringify
/** The flash for a cookie value, or null when there is none or it isn't one the booking actions wrote. */
export function bookingFlashMessage(value: string | undefined): BookingFlashMessage | null
//   JSON.parse in try/catch, then flashSchema.safeParse; then:
//   booked:            success "Booking confirmed." /
//                      `${joinNames(dogs)} ${dogs.length > 1 ? "are" : "is"} booked into ${className} on ${shortDateLabel(londonDateOf(at))} at ${formatLondonTime(at)}. A confirmation is in the demo inbox.`
//   cancelled:         success "Booking cancelled." / `${sessionContext(className, at)}. A confirmation is in the demo inbox.`
//   already-cancelled: info "This booking was already cancelled." (no body)
//   started:           info "This session has already started." / "Choose a later session from the timetable."
```

Done when: `npm run checks` passes.

### 4. Spots on the timetable and the bookings DAL

Files: `lib/dal/studio.ts` (change), `lib/dal/bookings.ts` (new)

`lib/dal/studio.ts`: keep `UpcomingSession` as it is and add

```ts
/** A timetable session: its slot's slug (the signed-out Book link) and how many dogs are booked into it. */
export type TimetableSession = UpcomingSession & { slotSlug: string; bookedDogs: number };
```

`listUpcomingSessions` now returns `Promise<TimetableSession[]>`. Signed out, each template occurrence adds
`slotSlug: slot.slug` and `bookedDogs: fillCount(slot.classType.capacity, slot.targetSpotsLeft)` (import from
`@/lib/studio/fill-plan`). Signed in, add `weeklySlot: { select: { slug: true } }` and
`_count: { select: { bookingDogs: true } }` to the select, then
`return rows.map(({ weeklySlot, _count, ...session }) => ({ ...session, slotSlug: weeklySlot.slug, bookedDogs: _count.bookingDogs }));`.
Update the comment on the signed-out branch: "computed from the template, with the fill plan's bookings".

`lib/dal/bookings.ts` (`import "server-only"`):

```ts
// The signed-in owner's bookings and the booking page's reads, from the session and never from input. Pages gate with
// requireOwnerPage first, so a missing owner here is a bug: fail closed by throwing, as lib/dal/dogs.ts does.
async function ownerScope(): Promise<{ demoSessionId: string; ownerUserId: string }>

export type BookingSession = {
	id: string; startsAt: Date; endsAt: Date; capacity: number; spotsLeft: number; classTypeId: string;
	classType: { slug: string; name: string; ownerAttends: boolean };
	instructor: { name: string };
};
/** A session in the owner's demo, or null when the id isn't one (another demo's looks the same: missing). */
export async function findBookingSession(id: string): Promise<BookingSession | null>
//   isRecordId(id) else null; classSession.findFirst({ where: { id, demoSessionId }, select: { ..., _count: { select: { bookingDogs: true } } } });
//   spotsLeft = spotsLeft(capacity, _count.bookingDogs) (from lib/studio/timetable).

/** The session id for a slot link's pair in the owner's demo, or null. (slot, start) is unique per demo. */
export async function findSessionIdBySlot(slotSlug: string, startsAt: Date): Promise<string | null>
//   classSession.findFirst({ where: { demoSessionId, startsAt, weeklySlot: { slug: slotSlug } }, select: { id: true } })

export type BookingDogOption = OwnerDog & { alreadyBooked: boolean };
/** The owner's live dogs, oldest first, each marked when it is already in `classSessionId` (by any booking). */
export async function listBookingDogOptions(classSessionId: string): Promise<BookingDogOption[]>
//   dog.findMany({ where: { demoSessionId, ownerUserId, removedAt: null }, orderBy: [{ createdAt: "asc" }, { id: "asc" }],
//     select: { ...OWNER_DOG_SELECT, bookingDogs: { where: { classSessionId }, select: { id: true } } } })
//   then map to { ...dog, alreadyBooked: bookingDogs.length > 0 }

/** Up to 3 other sessions of the same class with spots, from now to the end of the timetable's seven London days. */
export async function listAlternativeSessions(session: Pick<BookingSession, "id" | "classTypeId">, now: Date): Promise<{ id: string; startsAt: Date }[]>
//   end = londonWallClockToUtc(addCalendarDays(londonDateOf(now), TIMETABLE_DAYS), "00:00")
//   classSession.findMany({ where: { demoSessionId, classTypeId, id: { not: session.id }, startsAt: { gt: now, lt: end } },
//     orderBy: [{ startsAt: "asc" }, { id: "asc" }], select: { id, startsAt, capacity, _count: { select: { bookingDogs: true } } } })
//   keep those with spotsLeft > 0, take the first 3. (At most a week of one class: four rows.)

export type OwnerBooking = {
	id: string; startsAt: Date; endsAt: Date; className: string; ownerAttends: boolean; instructorName: string;
	dogs: { id: string; name: string; avatar: number }[];
};
/** The owner's bookings: upcoming (not started) soonest first, and past (started) most recent first. */
export async function listOwnerBookings(now: Date): Promise<{ upcoming: OwnerBooking[]; past: OwnerBooking[] }>
//   booking.findMany({ where: { demoSessionId, ownerUserId }, orderBy: [{ classSession: { startsAt: "asc" } }, { createdAt: "asc" }],
//     select: { id, classSession: { select: { startsAt, endsAt, classType: { select: { name, ownerAttends } }, instructor: { select: { name } } } },
//               dogs: { orderBy: { dog: { createdAt: "asc" } }, select: { dog: { select: { id, name, avatar } } } } } })
//   Dogs are not filtered by removedAt: past rows keep a removed dog's name and avatar.
//   Flatten, then split on startsAt > now; reverse the past list.
```

Done when: `npm run checks` passes (the timetable page still passes `spotsLeft(session.capacity, 0)` until step 8).

### 5. Book and cancel actions

Files: `app/actions/bookings.ts` (new)

`"use server"`, `const log = createLogger("bookingActions");`, a comment "Never log dog, owner or class names: ids only."
Follow `app/actions/dogs.ts` for structure and the flash cookie (`flashAndRedirect(flash: BookingFlash)`: set
`BOOKING_FLASH_COOKIE` with path `BOOKING_FLASH_PATH`, max age, `sameSite: "lax"`, `secure` in production,
`httpOnly: false` with the same comment as dogs; `revalidatePath("/account")`, `revalidatePath(TIMETABLE_PATH)`,
`redirect("/account")`).

```ts
export type BookingFormResponse = ResponseError | ResponseErrorPayload<BookingProblemPayload>;

/** The selected dog ids: trimmed, de-duplicated. Null when any value isn't an id or there are more than MAX_DOGS. */
function readDogIds(formData: FormData): string[] | null

export async function bookSession(sessionId: string, _prev: BookingFormResponse | undefined, formData: FormData): Promise<BookingFormResponse>
```

Shape of `bookSession`:

1. `requireOwner()`; return the DAL error as is (EXPIRED keeps the dog forms' message and link).
2. `isRecordId(sessionId)` else `log.warn` and `return err(BOOKING_SESSION_GONE_MESSAGE, "NOT_FOUND")`.
3. `const dogIds = readDogIds(formData)`. A local `refuse(problem, selected)` helper does
   `revalidatePath(bookSessionPath(sessionId))`, `log.warn("Refused booking, <kind>", { userId, sessionId })` and
   `return errPayload(copy title, { problem, selected }, code)` (message: `problemCopy(problem).title`; code
   `VALIDATION` for no-dogs, `CONFLICT` otherwise). `dogIds === null` → refuse unbookable with `[]`; empty → refuse
   no-dogs with `[]`.
4. Transaction (`const now = new Date()` before it), returning
   `{ kind: "booked"; dogNames: string[]; className: string; startsAt: Date } | { kind: "missing" } | { kind: "refused"; problem: BookingProblem }`:

```ts
// Bookings for one session run one at a time from here: the count and the insert can't interleave (standards §5).
await tx.$queryRaw`SELECT 1 FROM "ClassSession" WHERE id = ${sessionId} FOR UPDATE`;
const session = await tx.classSession.findFirst({
	where: { id: sessionId, demoSessionId },
	select: { startsAt: true, capacity: true, classType: { select: { name: true } } },
});
if (!session) return { kind: "missing" };
if (session.startsAt.getTime() <= now.getTime()) return { kind: "refused", problem: { kind: "started" } };
// Locked too, so a removal in another tab can't soft-delete a dog between this check and the insert.
await tx.$queryRaw`SELECT 1 FROM "Dog" WHERE id = ANY(${dogIds}) ORDER BY id FOR UPDATE`;
const dogs = await tx.dog.findMany({
	where: { id: { in: dogIds }, demoSessionId, ownerUserId, removedAt: null },
	orderBy: [{ createdAt: "asc" }, { id: "asc" }],
	select: { name: true },
});
if (dogs.length !== dogIds.length) return { kind: "refused", problem: { kind: "unbookable" } };
// Already-booked before full, so a double-click's second submit says "already booked", not "full".
const already = await tx.bookingDog.count({ where: { classSessionId: sessionId, dogId: { in: dogIds } } });
if (already > 0) return { kind: "refused", problem: { kind: "unbookable" } };
const left = spotsLeft(session.capacity, await tx.bookingDog.count({ where: { classSessionId: sessionId } }));
if (left === 0) return { kind: "refused", problem: { kind: "full" } };
if (dogIds.length > left) return { kind: "refused", problem: { kind: "too-many", requested: dogIds.length, spotsLeft: left } };
await tx.booking.create({
	data: {
		demoSessionId, classSessionId: sessionId, ownerUserId,
		dogs: { create: dogIds.map((dogId) => ({ dogId, demoSessionId, classSessionId: sessionId })) },
	},
	select: { id: true },
});
return { kind: "booked", dogNames: dogs.map((d) => d.name), className: session.classType.name, startsAt: session.startsAt };
```

5. `catch`: `isPrismaError(error, "P2002")` or `"P2003"` → refuse unbookable with `dogIds`; anything else
   `log.error(..., toError(error))` and `return err(BOOKING_SAVE_FAILED_MESSAGE, "SERVER")`.
6. After the try: `missing` → `log.warn` and `err(BOOKING_SESSION_GONE_MESSAGE, "NOT_FOUND")`; `refused` →
   `refuse(outcome.problem, dogIds)`; `booked` → `log.info("Booked a session", { userId, sessionId, dogs: dogIds.length })`
   and `flashAndRedirect({ kind: "booked", dogs: dogNames, className, startsAt: startsAt.toISOString() })` (outside
   any try).

```ts
export async function cancelBooking(bookingId: string): Promise<ActionResponse>
```

1. `requireOwner()`; return the DAL error.
2. `isRecordId(bookingId)` else flash `already-cancelled` (a made-up id behaves as missing).
3. In a try: `const now = new Date()`; read the booking scoped
   `{ id: bookingId, demoSessionId, ownerUserId }` selecting `classSession: { select: { startsAt, classType: { select: { name } } } }`.
   None → outcome `already-cancelled`. Started (`startsAt <= now`) → outcome `started`. Otherwise
   `booking.deleteMany({ where: { id: bookingId, demoSessionId, ownerUserId, classSession: { startsAt: { gt: now } } } })`
   (the scope and cutoff are in the write; dog rows cascade); count 0 → `already-cancelled` (cancelled in another tab
   between the read and the delete), else `cancelled` with the class name and start.
4. `catch`: `log.error` and `return err(BOOKING_CANCEL_FAILED_MESSAGE, "SERVER")`.
5. After the try: `log.warn` for already-cancelled and started, `log.info("Cancelled a booking", { userId, bookingId })`
   for cancelled; then `flashAndRedirect(...)` with the matching flash.

Done when: `npm run checks` passes.

### 6. Removing a booked dog

Files: `app/actions/dogs.ts` (change)

Replace the `prisma.dog.delete` in `removeDog` with a transaction that returns the dog's name, or null when it isn't the
owner's live dog:

```ts
const name = await prisma.$transaction(async (tx) => {
	// Locked, so a booking in another tab either finishes first (and its rows are dropped here) or sees the dog gone.
	await tx.$queryRaw`SELECT 1 FROM "Dog" WHERE id = ${dogId} FOR UPDATE`;
	const dog = await tx.dog.findFirst({ where: { id: dogId, demoSessionId, ownerUserId, removedAt: null }, select: { name: true } });
	if (!dog) return null;
	const upcoming = await tx.bookingDog.findMany({
		where: { dogId, classSession: { startsAt: { gt: now } } },
		select: { id: true, bookingId: true },
	});
	await tx.bookingDog.deleteMany({ where: { id: { in: upcoming.map((row) => row.id) } } });
	// A booking that was only for this dog has nothing left to book.
	await tx.booking.deleteMany({ where: { id: { in: upcoming.map((row) => row.bookingId) }, dogs: { none: {} } } });
	// Past (started) rows keep pointing at the dog, so it is soft-deleted; with none left it is deleted outright.
	if ((await tx.bookingDog.count({ where: { dogId } })) > 0) {
		await tx.dog.update({ where: { id: dogId }, data: { removedAt: now } });
	} else {
		await tx.dog.delete({ where: { id: dogId } });
	}
	return dog.name;
});
```

`const now = new Date()` before it. `null` → the existing `log.warn` and `err(DOG_GONE_MESSAGE, "NOT_FOUND")`. The
catch keeps `log.error` and `DOG_SAVE_FAILED_MESSAGE` (drop the P2025 branch: the scope is now checked in the read).
Replace the old comment about class-booking with the rule in one sentence. In `flashAndRedirect`, also
`revalidatePath("/account")` and `revalidatePath("/timetable")`, since spots and bookings change.

Done when: `npm run checks` passes.

### 7. UI kit additions

Files: `components/ui/icons.tsx` (change), `components/ui/button-classes.ts` (change), `components/ui/ConfirmDialog.tsx`
(change), `components/ui/DataTable.tsx` (new), `app/globals.css` (change)

- `icons.tsx`: `export function CheckIcon` with `LineIcon` and `<path d="M5 12.5l4.5 4.5L19 7.5" />` (the design's).
- `button-classes.ts`: append to `BASE`, with a comment "aria-disabled: a control that stays focusable for screen
  readers but does nothing (the timetable's Full)":
  `aria-disabled:cursor-not-allowed aria-disabled:border-border aria-disabled:bg-surface-sunken aria-disabled:text-ink-muted aria-disabled:hover:border-border aria-disabled:hover:bg-surface-sunken aria-disabled:hover:text-ink-muted aria-disabled:hover:shadow-none`.
- `ConfirmDialog.tsx`: two optional props. `triggerSize?: ButtonSize` passed to the trigger `Button` as `size`;
  `triggerContext?: string` rendered after the label inside the trigger as
  `<span className="sr-only"> {triggerContext}</span>` (doc: "Screen-reader context after the label, for a trigger
  repeated per row"). The trigger keeps its label and everything else.
- `DataTable.tsx` (server-safe, no `"use client"`): a table that stacks into labelled cards below `md`.

```tsx
export type DataColumn = { label: string; srOnly?: boolean };

/** A captioned table on a raised surface. Below md each row becomes a card and each cell shows its column name. */
export function DataTable({ caption, columns, children }: { caption: string; columns: readonly DataColumn[]; children: ReactNode })
//   <div className="rounded-lg border border-border bg-surface-raised md:overflow-hidden max-md:border-0 max-md:bg-transparent">
//     <table className="w-full border-collapse text-sm max-md:block">
//       <caption className="px-5 py-4 text-left font-display text-xl font-medium max-md:block max-md:px-0 max-md:pt-0 max-md:pb-3">
//       <thead className="max-md:sr-only"><tr> each <th scope="col" className="bg-surface-sunken px-5 py-3 text-left text-xs font-semibold tracking-wider text-ink-muted uppercase">
//         (srOnly: the label in <span className="sr-only">)
//       <tbody className="max-md:block">{children}</tbody>

export function DataRow({ children }: { children: ReactNode })
//   <tr className="max-md:mb-3.5 max-md:block max-md:rounded-lg max-md:border max-md:border-border max-md:bg-surface-raised max-md:px-4 max-md:py-2 max-md:shadow-soft">

/** A cell. `label` is its column's name, shown before it when stacked. `actions` is the trailing buttons cell. */
export function DataCell({ label, actions, children }: { label: string; actions?: boolean; children: ReactNode })
//   cell:    <td data-label={label} className="border-t border-border px-5 py-3.5 align-middle max-md:flex max-md:items-center max-md:gap-3 max-md:border-0 max-md:px-0 max-md:py-2 max-md:cell-label">
//   actions: <td className="border-t border-border px-5 py-3.5 text-right whitespace-nowrap max-md:mt-1.5 max-md:block max-md:px-0 max-md:pt-3 max-md:text-left">
```

- `globals.css`: after the `@theme` block, add:

```css
/* A stacked table cell (below md) names its column from data-label, as the design's tables do (components/ui/DataTable.tsx). */
@utility cell-label {
	&::before {
		content: attr(data-label);
		flex-shrink: 0;
		width: calc(var(--spacing) * 28);
		font-size: var(--text-xs);
		font-weight: 600;
		letter-spacing: 0.06em;
		text-transform: uppercase;
		color: var(--color-ink-muted);
	}
}
```

Done when: `npm run checks` passes and `node scripts/check-ui-tokens.mjs --base dev` reports nothing for these files.

### 8. Book and Full on timetable cards

Files: `app/timetable/_components/SessionCard.tsx` (change), `app/timetable/page.tsx` (change)

`SessionCard`: props become `{ session: UpcomingSession; dayLabel: string; spotsLeft: number; bookHref?: string }`
(doc: "Where Book goes. Without it the card shows no Book or Full button"). Compute
`const context = \`${session.classType.name}, ${dayLabel} at ${start}\`` and use it for the article's `aria-label` too.
After the badges row:

- full: `<Button variant="secondary" size="sm" aria-disabled="true" className="mt-1 justify-self-start xl:px-2 xl:text-xs">Full<span className="sr-only">: {context}</span></Button>`
- otherwise: `<ButtonLink href={bookHref} size="sm" className="mt-1 justify-self-start xl:px-2 xl:text-xs">Book<span className="sr-only"> {context}</span></ButtonLink>`

Update the doc comment ("...how many spots are left, and Book (or a disabled Full)").

`app/timetable/page.tsx`: add `getSignedInUser()` (from `@/lib/dal`) to the `Promise.all`; pass
`spotsLeft={spotsLeft(session.capacity, session.bookedDogs)}` and `bookHref={bookHref(session, user !== null)}` (from
`@/lib/bookings/links`); drop the "No Booking model exists yet" comment. The DAL and the page use the same cached
`getSignedInUser`, so the link and the data always agree.

Done when: `npm run checks` passes; signed out `/timetable` shows "Only 1 left" on Thursday Puppy Flow and Full on
Tuesday Senior, with Book linking to `/sign-in?need=owner&next=...`; signed in, Book links to `/book/<id>`.

### 9. Book a session page

Files: `app/book/_components/BookPageFrame.tsx` (new), `app/book/_components/BookingSummary.tsx` (new),
`app/book/_components/DogCheckbox.tsx` (new), `app/book/_components/BookingPanel.tsx` (new), `app/book/[id]/page.tsx`
(new), `app/book/page.tsx` (new)

`BookPageFrame` (server): the dog form page's frame (`DogFormPage`) with the design's copy:
`<div className="mx-auto w-full max-w-narrow px-5 pt-10 pb-16">`, a `<nav aria-label="Breadcrumb">` with
`<Link href="/timetable">` (BackIcon, "Back to timetable"), `<h1 className="mb-6 text-3xl sm:text-4xl">Book a
session</h1>`, then `<div className="grid gap-6">{children}</div>`.

`BookingSummary` (server, props `{ session: BookingSession }`): a
`<section aria-labelledby="booking-summary" className="rounded-lg border border-border bg-surface-raised p-6 shadow-soft">`
(`Card`'s surface classes, because `Card` can't render a section) containing a `flex flex-wrap items-start justify-between gap-3` row: `<div><Eyebrow>Class</Eyebrow><h2
id="booking-summary" className="mt-1 text-2xl">{name}</h2></div>` and the spots `Badge` (`SPOTS_TONE`, `spotsStatus`),
plus `<Badge tone="accent">Owner joins</Badge>` when `ownerAttends`. Then `<dl className="mt-4 grid gap-1.5 text-sm">`
with three `<div className="flex gap-4">` rows, `<dt className="w-20 shrink-0 text-ink-muted">` and
`<dd className="font-medium">`: When (`longWhenLabel`), With (instructor), Capacity (`capacitySummary`).

`DogCheckbox` (client-safe, no state; props `{ dog: BookingDogOption; checked: boolean; onChange: (checked: boolean) => void }`).
Step 12 changes this to an uncontrolled input (`defaultChecked`), so a refusal keeps the ticks:

```tsx
<label className="group relative flex min-h-18 cursor-pointer items-center gap-3.5 rounded-lg border-2 border-border-strong bg-surface-raised p-3 transition-colors duration-360 ease-calm hover:border-brand has-checked:border-brand has-checked:bg-brand-soft has-focus-visible:outline-3 has-focus-visible:outline-offset-3 has-focus-visible:outline-focus has-disabled:cursor-not-allowed has-disabled:border-border has-disabled:bg-surface-sunken">
	<DogAvatar avatar={dog.avatar} size="md" />
	<span className="min-w-0">
		<span className="block leading-snug font-semibold break-words">{dog.name}</span>
		<span className="block text-sm text-ink-muted">{dog.alreadyBooked ? "Already booked in this session" : `${dog.breed}, ${formatDogAge(dog.ageYears)}`}</span>
	</span>
	<input type="checkbox" name="dog" value={dog.id} checked={checked} disabled={dog.alreadyBooked} onChange={(e) => onChange(e.target.checked)}
		className="absolute inset-0 size-full cursor-pointer opacity-0 disabled:cursor-not-allowed" />
	<span aria-hidden="true" className="ms-auto grid size-6.5 shrink-0 place-items-center rounded-sm border-2 border-border-strong bg-surface-raised group-has-checked:border-brand group-has-checked:bg-brand">
		<CheckIcon className="size-4 text-brand-contrast opacity-0 group-has-checked:opacity-100" />
	</span>
</label>
```

`BookingPanel` (`"use client"`). Props:

```ts
type BookingPanelProps = {
	status: BookingStatus;
	classSlug: string;
	className: string;
	ownerAttends: boolean;
	spotsLeft: number;
	dogs: BookingDogOption[];
	/** Only for the full state: other sessions of this class with spots. */
	alternatives: { id: string; label: string; context: string }[];
	bookAction: (previous: BookingFormResponse | undefined, formData: FormData) => Promise<BookingFormResponse>;
};
```

- `const [state, formAction, pending] = useActionState(bookAction, undefined);`
- `problem` = the payload's problem when `state` is a refusal with a payload, else null. The shown view is
  `problem?.kind === "started" ? "started" : problem?.kind === "full" && status === "open" ? "full" : status` (the
  action's answer wins if the re-render hasn't caught up).
- Selection: `useState<string[]>(() => (state && !state.ok && "payload" in state ? state.payload.selected : []))`,
  so a no-JS re-render keeps it. Derived, never stored: `chosen = selected.filter(id => bookable dog ids include id)`
  (a dog booked or removed in another tab drops out).
- `alertRef` and `useEffect(() => { if (state && !state.ok) alertRef.current?.focus(); }, [state])`, as `DogForm`.
- Views (every alert `focusable`, `live={false}`, `ref={alertRef}` on the one that can follow a submit):
    - `started`: `AlertBanner tone="info"` "This session has already started." / "Choose a later session from the
      timetable." and `ButtonLink href="/timetable" variant="secondary" size="sm"` "View timetable".
    - `no-dogs`: `EmptyState` with `PawIcon` (`size-14 text-brand`), "Add a dog first", "You need at least one dog on
      your account to make a booking." and `ButtonLink href="/dogs/new"` "Add a dog".
    - `full`: `AlertBanner tone="error"` "This session is full." / "There are no spots left. Another time may suit
      you." Then, if `alternatives` is not empty, a `rounded-lg border border-border bg-surface-sunken p-5` panel with
      `<h3 className="text-lg">Other {className} sessions</h3>` and a `<ul className="mt-3 grid gap-2">` of
      `<li className="flex flex-wrap items-center justify-between gap-3">`: the label and
      `ButtonLink href={bookSessionPath(id)} variant="secondary" size="sm"` "Book" with
      `<span className="sr-only"> {context}</span>`.
    - `open`: `<form action={formAction} noValidate className="grid gap-5">`:
        - when `ownerAttends`: `AlertBanner tone="info" live={false}` "You join in." /
          `${className} is for dog and owner together. Bring a mat or borrow one of ours.`
        - `<fieldset aria-describedby="booking-hint">` with `<legend className="mb-3 font-semibold">Which dogs are
          coming?</legend>` and `<div className="grid gap-3 sm:grid-cols-2">` of `DogCheckbox` (onChange adds or
          removes the id from `selected`).
        - `<div id="booking-hint" aria-live="polite">` holding `capacityHint(spotsLeft, chosen.length)`: a hint is
          `<p className="text-sm text-ink-muted">`; a warning is `AlertBanner tone="warning" live={false}` with the
          body and `ButtonLink href={timetableHref(classSlug)} variant="secondary" size="sm"` "See other sessions".
          Without JavaScript the hint is the server's render and does not follow the ticks: on first load `chosen` is
          empty, so the static "N spots left. Choose the dogs who are coming." shows (step 12 revises this note).
        - the failure alert, when `state` is a failure and the view is `open`: with a problem, `problemCopy` (tone,
          title, body); without (EXPIRED, SERVER, NOT_FOUND), the message as the title, plus
          `<Link href="/sign-in">Create a new demo account</Link>` for EXPIRED, as `DogForm`. `id="booking-error"`.
        - actions `flex flex-wrap items-center gap-3`: `Button type="submit" size="lg" pending={pending}`
          ("Booking…" while pending, else "Confirm booking") and `ButtonLink href="/timetable" variant="quiet"
          size="lg"` "Cancel".

`app/book/[id]/page.tsx`:

```tsx
export const metadata: Metadata = { title: "Book a session" };

export default async function BookSessionPage({ params }: PageProps<"/book/[id]">) {
	const { id } = await params;
	await requireOwnerPage(bookSessionPath(id));
	// Another demo's session, a made-up id and a removed one all look the same: a 404.
	const session = await findBookingSession(id);
	if (!session) notFound();
	const now = new Date();
	const dogs = await listBookingDogOptions(session.id);
	const status = bookingStatus({ startsAt: session.startsAt, spotsLeft: session.spotsLeft, dogCount: dogs.length, now });
	const alternatives = status === "full" ? await listAlternativeSessions(session, now) : [];
	return (
		<BookPageFrame>
			<BookingSummary session={session} />
			<BookingPanel
				status={status}
				classSlug={session.classType.slug}
				className={session.classType.name}
				ownerAttends={session.classType.ownerAttends}
				spotsLeft={session.spotsLeft}
				dogs={dogs}
				alternatives={alternatives.map((s) => ({ id: s.id, label: dayTimeLabel(s.startsAt), context: sessionContext(session.classType.name, s.startsAt) }))}
				bookAction={bookSession.bind(null, session.id)}
			/>
		</BookPageFrame>
	);
}
```

`app/book/page.tsx` (the signed-out slot link, after sign-in):

```tsx
export const metadata: Metadata = { title: "Book a session" };

// Not in requiredRole (lib/auth/landing.ts) on purpose: an admin's sign-in must keep this return path so it lands on the
// owner-page notice. requireOwnerPage is the gate.
export default async function BookBySlotPage({ searchParams }: PageProps<"/book">) {
	const params = await searchParams;
	const slot = typeof params.slot === "string" ? params.slot : "";
	const at = typeof params.at === "string" ? params.at : "";
	await requireOwnerPage(`${BOOK_PATH}?${new URLSearchParams({ slot, at })}`);
	const link = parseSlotLink(params.slot, params.at);
	if (!link) notFound();
	const sessionId = await findSessionIdBySlot(link.slotSlug, link.startsAt);
	if (sessionId) redirect(bookSessionPath(sessionId));
	// A start that has passed may predate this demo's sessions: show the started state rather than a 404.
	if (link.startsAt.getTime() > Date.now()) notFound();
	return (
		<BookPageFrame>
			<AlertBanner tone="info" title="This session has already started." live={false}>
				<p>Choose a later session from the timetable.</p>
				<ButtonLink href="/timetable" variant="secondary" size="sm">View timetable</ButtonLink>
			</AlertBanner>
		</BookPageFrame>
	);
}
```

Done when: `npm run checks` and the ui tokens check pass; signed in as the owner, `/book/<id>` shows each state (open,
Doga's alert, full with alternatives, started, no dogs), booking Biscuit and Juniper lands on `/account`, and with
JavaScript off the form still books and shows server errors; as the admin it shows the owner-page notice.

### 10. My bookings

Files: `app/account/layout.tsx` (change), `app/account/page.tsx` (change), `app/account/error.tsx` (new),
`app/account/_components/BookingFlash.tsx` (new), `app/account/_components/BookingDogs.tsx` (new),
`app/account/_components/UpcomingBookings.tsx` (new), `app/account/_components/PastBookings.tsx` (new)

- `layout.tsx`: wrap `children` in `LiveStatusRegion`, as `app/dogs/layout.tsx`, and extend its comment the same way.
- `BookingFlash.tsx` (`"use client"`): `DogFlash`'s pattern for a `BookingFlashMessage`: deletes
  `BOOKING_FLASH_COOKIE` on mount (`Path=${BOOKING_FLASH_PATH}`), renders `<div className="mb-6">` with
  `AlertBanner tone={message.tone} title={message.title} live={false}` (body in a `<p>` when present) and
  `LiveStatus text={[title, body].filter(Boolean).join(" ")}`.
- `BookingDogs.tsx` (server-safe): `<span className="flex items-center gap-3">`, the avatars
  (`DogAvatar size="sm"`, decorative, in a `flex gap-1` span) and the names joined with ", ".
- `UpcomingBookings.tsx` (`"use client"`), props `{ bookings: UpcomingRow[] }` where
  `UpcomingRow = { id; className; ownerAttends; when; context; dogs: { id; name; avatar }[]; instructorName; dialogBody }`
  (all strings precomputed by the page). `useActionState<ActionResponse | undefined, string>(async (_prev, id) =>
  cancelBooking(id), undefined)` and `useState` for the id in flight, set in the confirm handler, as `DogForm`'s
  remove. A failure shows a focusable error `AlertBanner` above the table (focused in an effect on `state`), with the
  EXPIRED sign-in link as `DogForm`. The table: `DataTable caption="Upcoming"` with columns Class, When, Dogs, With,
  and `{ label: "Actions", srOnly: true }`; each `DataRow`: Class cell `<strong>` name and, when `ownerAttends`,
  `<Badge tone="accent">Owner joins</Badge>`; When (`tabular-nums`); Dogs (`BookingDogs`); With; and an actions cell
  with `ConfirmDialog` (`triggerLabel` "Cancel", or "Cancelling…" for the row in flight with `triggerPending`;
  `triggerVariant="danger-quiet"`, `triggerSize="sm"`, `triggerContext={row.context}`, title "Cancel this
  booking?", `confirmLabel` "Cancel booking", `cancelLabel` "Keep booking", body `row.dialogBody`; `onConfirm` sets the
  id and `startTransition(() => dispatch(row.id))`).
- `PastBookings.tsx` (server), props `{ bookings: PastRow[] }` (`UpcomingRow` without `context`/`dialogBody`, plus
  `status: "In progress" | "Finished"`): `DataTable caption="Past"` with columns Class, When, Dogs, With, Status;
  Status is `<Badge tone={status === "In progress" ? "info" : "muted"}>`.
- `error.tsx` (`"use client"`): `app/dogs/error.tsx`'s shape with `PageHeader title="My bookings"` and
  `AlertBanner tone="error" title="We could not load your bookings."`, `<p>Nothing has been changed. Check your
  connection and try again.</p>` and `Button variant="secondary" size="sm"` "Try again" calling `retry()`. No link.
- `page.tsx`: `metadata = { title: "My bookings" }`. `const session = await requireOwnerPage("/account");`
  `const now = new Date();` then `Promise.all([listOwnerBookings(now), cookies()])` and
  `bookingFlashMessage(cookieStore.get(BOOKING_FLASH_COOKIE)?.value)`. Map upcoming rows with `shortWhenLabel`,
  `sessionContext`, `cancelDialogBody(className, startsAt, dogs.map(d => d.name))`; past rows with `pastStatus`.
  Render:

```tsx
<>
	<PageHeader
		eyebrow={`Signed in as ${session.user.name}`}
		title="My bookings"
		action={
			<div className="flex flex-wrap gap-3">
				<ButtonLink href="/timetable">Book a session<PlusIcon className="size-5" /></ButtonLink>
				<ButtonLink href="/dogs" variant="secondary">My dogs</ButtonLink>
			</div>
		}
	/>
	<div className="mx-auto w-full max-w-6xl px-5 pb-16">
		{flash ? <BookingFlash key={`${flash.title}${flash.body ?? ""}`} message={flash} /> : null}
		<div className="grid gap-12">
			{upcoming.length > 0 ? <UpcomingBookings bookings={upcomingRows} /> : (
				<EmptyState icon={<CalendarIcon className="size-14 text-brand" />} title="No upcoming bookings"
					action={<ButtonLink href="/timetable">View timetable</ButtonLink>}>
					When you book a session it will appear here. The timetable shows the next seven days.
				</EmptyState>
			)}
			{past.length > 0 ? <PastBookings bookings={pastRows} /> : null}
			<p className="max-w-2xl text-ink-muted">This demo account and everything in it is deleted 24 hours after it was created.</p>
		</div>
	</div>
</>
```

`SignedInLead` stays (the admin page uses it); the account page no longer imports it.

Done when: `npm run checks` and the ui tokens check pass; after booking, `/account` shows the flash and the row;
Cancel opens the dialog (Escape keeps the booking, focus returns to the button), confirming shows "Booking
cancelled." and the timetable's spots return; at 375px both tables stack into labelled cards; as the admin `/account`
shows the owner-page notice.

### 11. Back to the booking after creating a demo

Files: `app/sign-in/_components/SignInPanel.tsx` (change), `app/sign-in/_components/DemoCredentials.tsx` (change),
`lib/auth/landing.ts` (change, comment only)

- `SignInPanel`: `const ownerReturn = safeNextPath(next, "OWNER");` (from `@/lib/auth/landing`, which is pure) and
  `<DemoCredentials credentials={demo.payload} continueHref={ownerReturn ?? undefined} />`. The new owner is signed in
  by the create action, so the owner check is the right one.
- `DemoCredentials`: optional `continueHref?: string` (doc: "A safe owner path to return to, such as the booking page
  the visitor came from"). The button is `ButtonLink href={continueHref}` "Continue where you left off" when given,
  otherwise the current `href="/account"` "Continue to my account".
- `lib/auth/landing.ts`: above `requiredRole`, add: "/book is left out on purpose: it would make safeNextPath drop an
  admin's return path, and the description wants the admin to land on the owner-page notice. Its pages gate with
  requireOwnerPage."

Done when: `npm run checks` passes; signed out, Book on a timetable card → sign-in → "Create a 24-hour demo account" →
"Continue where you left off" lands on the same session's booking page in the new demo; signing in with an admin
login from that sign-in page lands on the owner-page notice.

### 12. Keep the ticked dogs after a refusal

Files: `app/book/_components/DogCheckbox.tsx` (change), `app/book/_components/BookingPanel.tsx` (change)

Why: React resets a form after the action passed to `<form action>` finishes. The reset sets each checkbox back to its
default (`defaultChecked`), and with the step 9 controlled inputs React does not re-sync a box whose `checked` prop did
not change, so a refusal leaves the boxes unticked while `selected` still holds the dogs. With uncontrolled inputs whose
`defaultChecked` follows `chosen`, React keeps each box's default in step with the selection on every render, so the
reset restores exactly the current selection. Do not wrap `formAction` in `startTransition` (tried in the build, it does
not stop the reset).

`DogCheckbox`:

- Props become `{ dog: BookingDogOption; defaultChecked: boolean; onChange: (checked: boolean) => void }`.
- On the `<input>`, replace `checked={checked}` with `defaultChecked={defaultChecked}`. Keep `onChange` as it is
  (`onChange={(event) => onChange(event.target.checked)}`), and change nothing else in the markup.
- Doc comment: add a sentence, "The input is uncontrolled: its default follows the panel's selection, so the reset React
  runs after a form action restores the ticks."

`BookingPanel`:

- In the `dogs.map`, pass `defaultChecked={chosen.includes(dog.id)}` instead of `checked={chosen.includes(dog.id)}`.
  `selected`, `toggle`, `chosen` and the hint stay as they are.
- Replace the comment above `selected` with: "The selection survives a refusal. With JavaScript it is this state, and
  each box's defaultChecked follows it so the form reset after the action restores the ticks; without JavaScript the
  action's response carries it back and the server render ticks the boxes."

Plan text this revises: step 9's "controlled" `DogCheckbox` props and its no-JS note. The no-JS note now reads: without
JavaScript the hint and the ticks are the server's render: on first load nothing is ticked and the static "N spots left.
Choose the dogs who are coming." shows; after a refusal the page renders with the submitted dogs ticked (still bookable
ones only) and the hint for that many dogs. Ticking boxes without JavaScript does not update the hint.

Done when: `npm run checks` passes and `__tests__/unit/app/book/_components/BookingPanel.test.tsx` "shows the refusal's
alert, focuses it and keeps the selection" passes; in the browser, ticking more dogs than spots and confirming shows the
refusal with the same boxes still ticked and the warning hint unchanged.

## Behaviour the tests must cover

Fill plan and demo creation
- `fillCount` and `regularsForSlot`: counts, wrapping, never below 0, throws when a slot needs more regulars than exist.
- A new demo has the 12 regulars' dogs (ownerName set, no ownerUserId, the template's fields) and each session's booked
  dogs equal capacity minus the slot's `targetSpotsLeft` (Tue Senior and Wed Calm full, Thu Puppy 1 left, Fri Doga 2
  left); all regular bookings have no owner login; a failure in this step rolls the whole demo back.
- Signed out, the timetable shows the same spots left as a fresh demo, without a database read.

Timetable
- Book links to `/book/<id>` signed in and to `/sign-in?need=owner&next=/book?slot=...&at=...` signed out; full cards
  show a Full button with `aria-disabled` and no link; both have the "<Class>, <day> at <time>" screen-reader context.
- Spots and badges come from real bookings ("Only N left" at 2 or fewer, Full at 0) and drop after a booking.

Booking (action and transaction)
- Books one or more of the owner's live dogs, sets the flash and redirects to `/account`.
- Refusals book nothing: no dogs selected; more dogs than spots (with N, M and K in the message); a dog already in the
  session (any booking, including a second booking by the same owner, which is otherwise allowed); a removed dog,
  another owner's or another demo's dog, a made-up id, more than 10 ids; session full; session started; unknown or
  another demo's session id. Each refusal returns the selected ids.
- Two parallel bookings for the last spot end with exactly one booked; a double submit books once and the second gets
  "Some of these dogs can no longer be booked into this session."
- Signed out, expired and admin sessions are rejected before any database call.

Cancelling
- Deletes the booking and its dog rows and frees the spots; flash "Booking cancelled." with class, day and time.
- Another owner's or demo's booking, a made-up id and an already-cancelled booking get the info "This booking was
  already cancelled." and change nothing; a started booking gets "This session has already started." and is kept.
- Signed out, expired and admin are rejected before any database call.

Booking page and slot link
- 404 for an unknown or another demo's session id; the admin gets the owner-page notice; signed out goes to sign-in
  with the return path.
- States: open (hint updates as dogs are ticked, warning and "See other sessions" when too many), Doga's "You join
  in." alert, already-booked dogs disabled with "Already booked in this session", full with up to 3 same-class
  sessions with spots in the next 7 days (none shown when there are none), started, no live dogs.
- Errors focus the alert; after a refusal the ticked boxes stay ticked (the form reset restores them) and the hint
  matches them; a dog booked in another tab drops out of the kept selection; without JavaScript the first load shows the
  static hint and a refusal re-renders with the submitted, still bookable dogs ticked.
- `/book?slot&at`: a valid pair resolves to the visitor's own session (redirect to `/book/<id>`); unknown slug,
  malformed or non-canonical instant, missing or repeated params → 404; a past pair with no session shows the started
  state.
- After creating a demo from that sign-in page, "Continue where you left off" goes to the booking path; an unsafe or
  admin-only `next` falls back to "Continue to my account".

My bookings
- Upcoming soonest first with Cancel and the "Owner joins" badge; Past most recent first with "In progress" (start to
  end) or "Finished"; a removed dog still shows on past rows; another owner's bookings never appear.
- Empty state when nothing is upcoming; the Past table only with rows; the error boundary's copy and Try again.
- The flash shows once (cookie deleted) and is announced through the layout's live region; a tampered cookie shows
  nothing.
- The cancel dialog: body copy (place/places), Escape and "Keep booking" keep the booking, focus returns to the button.

Removing a dog
- With no bookings it is deleted; with only upcoming bookings its rows go, a booking left empty is deleted, another
  dog's booking stays, and the dog is deleted; with past rows it is soft-deleted, disappears from My dogs and the
  booking page, and past rows still show its name and avatar.

Pure helpers: `capacityHint`, `problemCopy`, `joinNames`, `plural`, the date labels, `bookingStatus`, `pastStatus`,
`parseSlotLink`, `bookHref`, `bookingFlashMessage`.

Existing tests that this plan's behaviour changes (the test writer updates them; none is deleted):
- `__tests__/integration/lib/demo/starter-dogs.test.ts`: whole-table dog counts now include the 12 regulars per demo.
- `__tests__/integration/app/timetable/page.test.ts`: the signed-out view now shows the fill plan ("Only N left",
  Full), and `>Full<` also matches the new Full button.
- `__tests__/unit/app/timetable/page.test.tsx`: the page now calls `getSignedInUser` from `@/lib/dal` (mock it) and
  reads `bookedDogs`/`slotSlug` from each session.
- Any test asserting `/account`'s old "Your account" heading or lead (for example the signed-in a11y spec).

## Out of scope

- Confirmation and cancellation emails (demo-inbox); the copy already mentions the demo inbox.
- Admin views of bookings and attendance (admin-timetable), waitlist (v1), payments and counting the owner as a spot in
  Doga (v2), a booking rate limit.
- Regulars for demos created before this ships.
- The FAQ's "Can I cancel a booking?" answer and renaming the nav's "My account" (see Open questions in the summary).

## Assumptions

- Dates in the confirm flash, the cancel dialog and flash and the screen-reader context use the design's short form
  ("Sun 20 Dec at 10:00"), not the weekday alone the description's example shows ("on Sunday at 10:00"): within a
  seven-day timetable that starts today, a weekday alone can be ambiguous.
- Copy the description doesn't give comes from the design: the "Not enough spots" warning body, Doga's alert body
  ("<Class> is for dog and owner together. Bring a mat or borrow one of ours."), the summary card's "Class" eyebrow.
  New copy: "We could not cancel your booking. Try again in a moment.", "This session is no longer on the timetable."
  (a session id that vanished between opening and submitting), and "Continue where you left off".
- The regulars' ages and avatars are invented (the template had none and the Dog model requires them).
- Each slot is filled by the same regulars every week (rotating start per slot), so admin-timetable's lists look like
  real regulars.
- `/book` stays out of `requiredRole`, so the proxy safety net doesn't cover it; every booking page gates with
  `requireOwnerPage`.
