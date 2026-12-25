# Special sessions: plan

## Approach

A special session is a `ClassSession` row with no weekly slot and a title of its own. Booking, waitlist, cancelling,
attendance and the purge already work on `ClassSession`, so they need no new logic, only the right name. One helper,
`sessionName`, picks the title or the class type's name, and every place that names a session uses it.

Admin writes go through a new action file and take the existing locks in the existing order: the studio lock (limit,
clash, class type removal), then the session row lock that booking takes. Whether anyone is booked is read under those
locks, never taken from the page.

The seeded special carries a `templateSlug`, so the signed-out Book link can name it whatever its date, even after the demo's
admin has retitled it.

Booking takes the same row lock, so a booking either lands first (and the edit is refused) or second. A booking that lands
second was made from a page showing the old date, so the booking form also sends what it showed, and a changed special is
refused with "This session has changed." (step 6).

## Changes at a glance

- Data model: `ClassSession.weeklySlotId` becomes optional; new `title`, `note` and `templateSlug` (all optional), a unique on
  `(demoSessionId, templateSlug)` and a check constraint. Migration `special_sessions`. No backfill
- Dependencies: none
- Routes, actions and components:
  - New: `app/actions/studio/specials.ts` (`createSpecial`, `updateSpecial`, `updateSpecialText`, `removeSpecial`),
    `lib/admin/special-form.ts`, `lib/studio/session-name.ts`, `components/SpecialBadge.tsx`,
    `app/admin/classes/_components/{SpecialsPanel,SpecialEditor,SpecialForm,RemoveSpecialButton}.tsx`
  - Changed actions: `bookings.ts`, `waitlist.ts`, `studio/{bookings,sessions,class-types}.ts`
  - Changed modules: `lib/dal/{studio,bookings,admin}.ts`, `lib/studio/{template,clone-template,generate-sessions}.ts`,
    `lib/bookings/{links,booking-rules,booking-copy}.ts`, `lib/waitlist/settle-session.ts`, `lib/dates/london-time.ts`,
    `lib/admin/{studio-rules,class-type-form,slot-form,week,studio-locks}.ts`
  - Changed UI: `app/timetable`, `app/book`, `app/book/[id]`, `app/admin`, `app/admin/classes`, `app/admin/sessions/[id]`,
    `components/ui/{Tabs,Badge}.tsx`
  - From review round 2 (steps 13 and 14): new `lib/site/form-without-reset.ts`; changed `SpecialForm.tsx`, `SlotForm.tsx`,
    `ClassTypeForm.tsx` and `app/dogs/_components/DogForm.tsx`
  - No new routes. `/book` also accepts `?special=<slug>`, and `/admin/classes` accepts `?tab=specials`
- Exceptions to the gate: none. No test file is deleted

### Existing tests this plan changes on purpose

The builder can't edit tests, and the test writer runs only after the last step. `npm run checks` type-checks the tests, so
**from step 1 until the tests are written, `tsc` fails in the files marked (types), and only there.** "Checks pass" in the steps
below means: ESLint is clean and every `tsc` error is in one of those files. Log the `tests needed` lines in step 1 and carry
on. An error in any other file is yours to fix.

| Test file | What changes |
| --- | --- |
| `__tests__/integration/lib/studio/fill-plan.test.ts` (types) | `weeklySlot` and `slotSlug` can be null; the fill check and the signed-in/out comparison must cover the special too |
| `__tests__/integration/lib/studio/clone-template.test.ts` (types) | `weeklySlot` can be null; 76 sessions, 61 upcoming, 99 studio rows per demo |
| `__tests__/integration/lib/studio/past-week.test.ts` (types) | `weeklySlot` can be null; 61 upcoming |
| `__tests__/integration/lib/dal/bookings.test.ts` (types) | `own.weeklySlot` can be null |
| `__tests__/integration/app/actions/studio/sessions.test.ts` (types) | `session.weeklySlotId` can be null (the archived slot test); `fillCancelled` picks only weekly sessions |
| `__tests__/integration/app/actions/studio/cancelled-sessions.test.ts` (types) | `session.weeklySlotId` can be null (the slot link test) |
| `__tests__/integration/app/actions/bookings.test.ts` | `openSession` picks a weekly session, never the special |
| `__tests__/integration/app/actions/booking-emails.test.ts` | `openSession` picks a weekly session, never the special |
| `__tests__/integration/lib/dal/studio.test.ts` | 61 signed-out sessions |
| `__tests__/unit/lib/dal/studio.test.ts` | 61 signed-out sessions; the special's capacity and length are its own |
| `__tests__/a11y/admin.spec.ts` | The cancel test takes the first Book link on `/timetable`, which is now the special (8 to 14 days ahead, so never in the week). It must book a session from the week. `/admin/classes` has a third tab to scan |

## Build order

Two rules for every step:

- Existing tests build some DTO types by hand. Where a step says a field is **optional**, keep it optional, and only add the key
  when there is a value.
- Test `title` for truthiness (`title ? ... : ...`) when mapping rows.

### 1. Data model and migration
Files: `prisma/schema.prisma` (change), `prisma/migrations/<timestamp>_special_sessions/migration.sql` (new),
`lib/studio/clone-template.ts`, `lib/dal/studio.ts`, `lib/bookings/links.ts` (change)

In `ClassSession`, replace the two `weeklySlot` lines and add the new fields after `capacity`:

```prisma
  // Null for a special session (special-sessions): a one-off with no weekly slot, which has a title instead.
  weeklySlotId  String?
  weeklySlot    WeeklySlot?  @relation(fields: [weeklySlotId], references: [id], onDelete: NoAction)
```

```prisma
  // A special session's own name, shown in place of the class type's. Set exactly when weeklySlotId is null: a check
  // constraint in the special_sessions migration holds that, because Prisma can't express it.
  title         String?
  // A special session's optional plain-text note.
  note          String?
  // The template special this row was copied from ("long-lie-down"), so the signed-out Book link finds it whatever its date
  // or title. Null for weekly sessions and for specials the admin adds.
  templateSlug  String?
```

Add below the existing `@@unique([weeklySlotId, startsAt])`:

```prisma
  // Nulls are distinct in Postgres, so only template specials are held to one per demo.
  @@unique([demoSessionId, templateSlug])
```

Change the first sentence of the model's comment to "One dated occurrence of a weekly slot, or a special session with no slot."

Start the databases (`docker compose --env-file .env.local up -d`), then run
`npx prisma migrate dev --create-only --name special_sessions`. The SQL must add three nullable `TEXT` columns, drop `NOT NULL`
from `weeklySlotId` and create the unique index (dropping and re-creating the slot foreign key, still `ON DELETE NO ACTION`, is
also fine). Before applying it, add at the end:

```sql
-- A session has a weekly slot or a title, never both and never neither. Prisma can't express this.
ALTER TABLE "ClassSession" ADD CONSTRAINT "ClassSession_slot_or_title_check" CHECK (("weeklySlotId" IS NULL) = ("title" IS NOT NULL));
```

Then `npx prisma migrate dev` and `npx prisma generate`.

Keep the app compiling:

- `lib/dal/studio.ts`: `TimetableSession.slotSlug` becomes `string | null` (null for a special), mapped as
  `slotSlug: weeklySlot?.slug ?? null`.
- `lib/bookings/links.ts`: `bookHref` takes `slotSlug: string | null`:

  ```ts
  export function bookHref(session: { id: string; slotSlug: string | null; startsAt: Date }, signedIn: boolean): string {
  	if (signedIn) return bookSessionPath(session.id);
  	// Signed-out sessions come from the template, so one without a link is a broken template: fail loudly.
  	if (session.slotSlug === null) throw new Error(`Session ${session.id} has no signed-out link`);
  	return signInPath("OWNER", bookSlotPath(session.slotSlug, session.startsAt));
  }
  ```
- `lib/studio/clone-template.ts`, `createRegularsAndBookings`: at the top of the loop, `const slug = session.weeklySlot?.slug;`
  then `const slotIndex = slug === undefined ? undefined : slotIndexBySlug.get(slug);`, with `slug` in the error message. Step 3
  replaces this.

Log one `tests needed` line in `log.md` for each row of the table above.

Done when: `npx prisma migrate status` is up to date, and `tsc` errors are only in the (types) files.

### 2. Name every session through one helper
Files: `lib/studio/session-name.ts` (new); `app/actions/bookings.ts`, `app/actions/waitlist.ts`, `app/actions/studio/bookings.ts`,
`app/actions/studio/sessions.ts`, `lib/waitlist/settle-session.ts`, `lib/dal/bookings.ts` (change)

```ts
/** What a session is called: a special's own title, otherwise its class type's name. For database rows. */
export function sessionName(session: { title: string | null; classType: { name: string } }): string {
	return session.title ?? session.classType.name;
}

/** The same for the sessions the pages are given, where a special's own details sit under `special`. */
export function shownSessionName(session: { special?: { title: string }; classType: { name: string } }): string {
	return session.special?.title ?? session.classType.name;
}
```

At each place below, add `title: true` to the session's `select`, beside `classType`, and set `className` with
`sessionName(...)`. The `className` fields keep their name and now mean "what the session is called".

- `bookings.ts`: `bookSession` (the booked outcome) and `cancelBooking` (the cancelled outcome)
- `waitlist.ts`: `claimSpots` (the booked outcome)
- `studio/bookings.ts`: `cancelBookingAsStudio`
- `studio/sessions.ts`: `cancelSession`. Also add `revalidatePath(ADMIN_CLASSES_PATH);` to its revalidations: a cancelled special
  leaves the Special sessions tab
- `settle-session.ts`: `settleSession` (the notices)
- `lib/dal/bookings.ts`: `listOwnerWaitlist` and `listOwnerBookings`

Leave the "This is a Doga class" sentence in the confirmation email as it is.

Done when: checks pass, and `grep -rn "classType.name" app/actions/bookings.ts app/actions/waitlist.ts app/actions/studio lib/waitlist`
finds nothing.

### 3. The seeded special
Files: `lib/studio/template.ts`, `lib/studio/generate-sessions.ts`, `lib/studio/clone-template.ts`, `lib/dal/studio.ts`,
`lib/bookings/links.ts`, `lib/dal/bookings.ts`, `app/book/page.tsx` (change)

`template.ts`:

```ts
/** A one-off session every new demo starts with. Its length and capacity are its own, not its class type's. */
export type TemplateSpecial = {
	slug: string;
	title: string;
	note: string | null;
	weekday: Weekday;
	/** Europe/London wall clock, "HH:MM". */
	startTime: string;
	durationMinutes: number;
	capacity: number;
	classTypeSlug: string;
	instructorSlug: string;
	/** Spots left once the regulars' bookings exist, as for a weekly slot. */
	targetSpotsLeft: number;
};
export type ResolvedTemplateSpecial = TemplateSpecial & { classType: StudioClassType; instructor: StudioInstructor };
```

`StudioTemplate` gains `specials: readonly TemplateSpecial[]`, and `STUDIO_TEMPLATE`, after `weeklySlots`:

```ts
	// Slugs here must differ from the weekly slots': the regulars are booked by slug across both.
	specials: [
		{
			slug: "long-lie-down",
			title: "The Long Lie Down",
			note: "Ninety minutes, of which eighty are spent lying down. Blankets are provided. Snoring is permitted.",
			weekday: "SUNDAY",
			startTime: "15:00",
			durationMinutes: 90,
			capacity: 8,
			classTypeSlug: "senior-dog-gentle-stretch",
			instructorSlug: "ravi-menon",
			targetSpotsLeft: 3,
		},
	],
```

Add `resolveTemplateSpecials(template = STUDIO_TEMPLATE): ResolvedTemplateSpecial[]`. It does what `resolveTemplateSlots` does, so
move the lookup into one private function both use:
`findClassAndInstructor(template, entry: { slug: string; classTypeSlug: string; instructorSlug: string })`, returning
`{ classType, instructor }` or throwing the existing error (reworded "Template entry ...").

`generate-sessions.ts`:

```ts
/**
 * A template special's one date: its weekday in the 8 to 14 days ahead of `now`. Always past the timetable's seven days, so it
 * shows in the Special sessions section and not yet in the week.
 */
export function templateSpecialOccurrence<S extends SlotForGeneration>(special: S, now: Date): Occurrence<S> {
	const today = londonDateOf(now);
	// 1 to 7 days to the next one (today's weekday counts as 7), and then a week more.
	const toNext = (WEEKDAY_NUMBER[special.weekday] - dayOfWeek(today) + 7) % 7 || 7;
	const startsAt = londonWallClockToUtc(addCalendarDays(today, toNext + 7), special.startTime);
	return { slot: special, startsAt, endsAt: new Date(startsAt.getTime() + special.durationMinutes * MINUTE_MS) };
}
```

`clone-template.ts`:

- `cloneStudioTemplate`: after the weekly `createMany`, a second `db.classSession.createMany` over
  `resolveTemplateSpecials()`, each with `demoSessionId`, `title`, `note`, `templateSlug: special.slug`, the class type and
  instructor ids (`idFor`), `startsAt` and `endsAt` from `templateSpecialOccurrence(special, now)` and
  `capacity: special.capacity`. No `weeklySlotId`. Mention the special in the function's comment.
- `createRegularsAndBookings`: replace `slotIndexBySlug` with a map over both lists, so the special continues the slots' rotation
  of regulars:

  ```ts
  const fills = new Map(
  	[...STUDIO_TEMPLATE.weeklySlots, ...STUDIO_TEMPLATE.specials].map((entry, index) => [
  		entry.slug,
  		{ index, targetSpotsLeft: entry.targetSpotsLeft },
  	]),
  );
  ```

  Select `templateSlug: true` too. In the loop: `const slug = session.weeklySlot?.slug ?? session.templateSlug;` and
  `const fill = slug ? fills.get(slug) : undefined;`. Throw the existing error when there is none, then use
  `fillCount(session.capacity, fill.targetSpotsLeft)` and `regularsForSlot(fill.index, count, ...)`.

`lib/dal/studio.ts`:

```ts
/** What makes a session a special: its own title and note. Weekly sessions don't have it. */
export type SpecialDetails = { title: string; note: string | null; templateSlug: string | null };
```

- `UpcomingSession` gains **optional** `special?: SpecialDetails`.
- Signed in: select `title`, `note` and `templateSlug`, take them out of the spread, and add
  `...(title ? { special: { title, note, templateSlug } } : {})`.
- Signed out: build the weekly list as now, then one object per `resolveTemplateSpecials()` with the same keys: `id`
  `template-${slug}-${startsAt.toISOString()}`, `capacity: special.capacity`, `slotSlug: null`,
  `bookedDogs: fillCount(special.capacity, special.targetSpotsLeft)` and
  `special: { title, note, templateSlug: special.slug }`. Return both lists joined and sorted by `startsAt`.

`lib/bookings/links.ts`:

```ts
/** The signed-out link to a template special. It names the special and not its date, so it still lands after the week rolls over. */
export function bookSpecialPath(templateSlug: string): string {
	return `${BOOK_PATH}?${new URLSearchParams({ special: templateSlug })}`;
}

/** The special a link names, or null when it is missing, repeated or not one of the template's. */
export function parseSpecialLink(raw: unknown): string | null {
	return typeof raw === "string" && STUDIO_TEMPLATE.specials.some((special) => special.slug === raw) ? raw : null;
}
```

`bookHref`'s session type gains `special?: { templateSlug: string | null }`. Signed out, when `session.special?.templateSlug` is
set, return `signInPath("OWNER", bookSpecialPath(session.special.templateSlug))`, before the slot link.

`lib/dal/bookings.ts`: `findSessionIdByTemplateSlug(templateSlug: string): Promise<string | null>`, modelled on
`findSessionIdBySlot`, with `where: { demoSessionId, templateSlug }`.

`app/book/page.tsx`: straight after `const params = await searchParams;`:

```tsx
	if (params.special !== undefined) {
		const raw = typeof params.special === "string" ? params.special : "";
		await requireOwnerPage(bookSpecialPath(raw));
		const special = parseSpecialLink(params.special);
		const specialId = special ? await findSessionIdByTemplateSlug(special) : null;
		// Removed by the demo's admin, or a demo older than specials: the usual not-found page.
		if (!specialId) notFound();
		redirect(bookSessionPath(specialId));
	}
```

Done when: checks pass, and in a new demo, opening `/book?special=long-lie-down` as the owner lands on that session, on a Sunday at
15:00 to 16:30 with 3 spots left.

### 4. Class type edits and other sessions leave specials alone
Files: `app/actions/studio/class-types.ts`, `lib/admin/studio-rules.ts`, `lib/admin/studio-locks.ts`, `lib/dal/bookings.ts` (change)

- `updateClassType`: add `weeklySlotId: { not: null }` to the `where` of the `upcoming` query and extend its comment: "A special
  keeps its own capacity and length, so it is ignored too." Capacity, length and settling all work from `upcoming`.
- `lockUpcomingClassSessions`: add `AND "weeklySlotId" IS NOT NULL` to its SQL, and say "weekly session" in its comment.
- `removeClassType`: after the live slots check:

  ```ts
  const upcomingSpecials = await tx.classSession.count({
  	where: { demoSessionId, classTypeId, weeklySlotId: null, cancelledAt: null, startsAt: { gt: now } },
  });
  if (upcomingSpecials > 0) return { ok: false, reason: "special", response: err(CLASS_TYPE_HAS_SPECIAL_MESSAGE, "CONFLICT") };
  ```
- `studio-rules.ts`: `export const CLASS_TYPE_HAS_SPECIAL_MESSAGE = "This class has an upcoming special session. Change, remove or cancel it first.";`
- `listAlternativeSessions`: add `weeklySlotId: { not: null }` to its `where`, with the comment "The list shows only dates, so a
  special would look like an ordinary session."

Done when: checks pass, and changing Senior Dog Gentle Stretch's capacity leaves The Long Lie Down at 8.

### 5. The special session form rules and actions
Files: `lib/admin/special-form.ts`, `app/actions/studio/specials.ts` (new); `lib/admin/class-type-form.ts`, `lib/admin/slot-form.ts`,
`lib/admin/studio-rules.ts`, `lib/admin/week.ts`, `lib/dates/london-time.ts`, `lib/studio/generate-sessions.ts` (change)

**Shared pieces, moved and not copied:**

- `class-type-form.ts`: pull the two number fields out as `export const durationField = ...` and
  `export const capacityField = ...`, and export `MULTI_LINE_CONTROL` and `TEXT_HAS_CONTROL`. The schema uses them; nothing else
  changes.
- `slot-form.ts`: likewise `export const startTimeField`, `classTypeIdField` and `instructorIdField`.
- `london-time.ts`: add `parseCalendarDateKey(raw: string): CalendarDate | null`: the regex, conversion and read-back check now
  in `parseWeekKey`, comment included. `parseWeekKey` calls it and keeps its string and Monday checks.
- `generate-sessions.ts`:

  ```ts
  /**
   * The last start in a demo's window: the London wall-clock minute of `windowStart`, SESSION_HORIZON_DAYS days later. The same
   * bound generateOccurrences holds the weekly sessions to.
   */
  export function sessionWindowEnd(windowStart: Date): Date {
  	return londonWallClockToUtc(addCalendarDays(londonDateOf(windowStart), SESSION_HORIZON_DAYS), formatLondonTime(windowStart));
  }
  ```

**`studio-rules.ts`:**

```ts
export const SPECIAL_TITLE_MAX = 60;
export const SPECIAL_NOTE_MAX = 300;
/** Running, upcoming specials per demo. Started and cancelled ones don't count; MAX_CANCELLED_SESSIONS bounds the cancelled. */
export const MAX_UPCOMING_SPECIALS = 6;
export const SPECIAL_ADDED_MESSAGE = "Special session added.";
export const SPECIAL_SAVED_MESSAGE = "Special session saved.";
export const SPECIAL_CAP_MESSAGE = `You can have up to ${MAX_UPCOMING_SPECIALS} upcoming special sessions. Remove or cancel one to add another.`;
export const SPECIAL_GONE_MESSAGE = "This special session is no longer on the timetable.";
export const SPECIAL_STARTED_MESSAGE = "This special session has already started, so it can't be changed.";
export const SPECIAL_CANCELLED_MESSAGE = "This special session was cancelled, so it can't be changed.";
export const SPECIAL_BOOKED_MESSAGE =
	"A dog is booked, held or waiting in this session, so only its title and note can change. Nothing was saved.";
export const SPECIAL_BOOKED_REMOVE_MESSAGE =
	"A dog is booked, held or waiting in this session, so it can't be removed. Cancel the session instead.";
export const SPECIAL_LOCKED_HINT =
	"A dog is booked, held or waiting, so only the title and note can change. To change anything else, cancel the session and add a new one.";
export const SPECIAL_PAST_MESSAGE = "Pick a date and time in the future.";
export const SPECIAL_PAST_MIDNIGHT_MESSAGE = "This session would end after midnight. Pick an earlier start time or a shorter length.";

/** "Pick a start no later than Fri 22 Jan, 09:31." */
export function specialWindowMessage(lastStart: Date): string {
	return `Pick a start no later than ${shortDateLabel(londonDateOf(lastStart))}, ${formatLondonTime(lastStart)}.`;
}

/** "Ravi Menon already has Doga on Sun 3 Jan, 15:00 to 16:00. Pick another time or instructor." */
export function specialClashMessage(instructorName: string, sessionTitle: string, startsAt: Date, endsAt: Date): string {
	return `${instructorName} already has ${sessionTitle} on ${shortWhenLabel(startsAt, endsAt)}. Pick another time or instructor.`;
}

export function specialRemovedMessage(title: string): string {
	return `${title} has been removed.`;
}
```

(`shortWhenLabel` comes from `booking-copy`, which this file already imports from.)

**`special-form.ts`**, in the shape of `slot-form.ts`:

```ts
const TITLE_REQUIRED = "Enter a title.";
const TITLE_TOO_LONG = `Use ${SPECIAL_TITLE_MAX} characters or fewer.`;
const TITLE_HAS_CONTROL = "The title can't contain line breaks or hidden characters.";
const NOTE_TOO_LONG = `Use ${SPECIAL_NOTE_MAX} characters or fewer.`;
const DATE_INVALID = "Pick a date.";

export const specialFormSchema = z.object({
	title: z
		.string({ error: TITLE_REQUIRED })
		.trim()
		.min(1, { error: TITLE_REQUIRED, abort: true })
		.max(SPECIAL_TITLE_MAX, { error: TITLE_TOO_LONG, abort: true })
		.regex(/^[^\p{Cc}]*$/u, { error: TITLE_HAS_CONTROL }),
	// Line breaks are normalised to \n before measuring, as in class-type-form. An empty note is stored as null.
	note: z
		.string({ error: NOTE_TOO_LONG })
		.overwrite((text) => text.replace(/\r\n?/g, "\n"))
		.trim()
		.max(SPECIAL_NOTE_MAX, { error: NOTE_TOO_LONG, abort: true })
		.regex(MULTI_LINE_CONTROL, { error: TEXT_HAS_CONTROL })
		.transform((text) => (text === "" ? null : text)),
	classTypeId: classTypeIdField,
	instructorId: instructorIdField,
	date: z
		.string({ error: DATE_INVALID })
		.trim()
		.transform((value, ctx) => {
			const date = parseCalendarDateKey(value);
			if (date) return date;
			ctx.addIssue({ code: "custom", message: DATE_INVALID });
			return z.NEVER;
		}),
	startTime: startTimeField,
	durationMinutes: durationField,
	capacity: capacityField,
});
/** The only fields that can change once a dog is booked, held or waiting. */
export const specialTextSchema = specialFormSchema.pick({ title: true, note: true });

export type SpecialFormResponse = ActionFormResponse<typeof specialFormSchema.shape>;
```

Plus `readSpecialFormData(formData)`, returning all eight raw values with `note: formData.get("note") ?? ""`.

**`specials.ts`** (`"use server"`, logger `studioSpecialActions`, ids only in logs). Follow `slots.ts` for the overall shape of
each action: `requireAdmin` first, `isRecordId` (else `SPECIAL_GONE_MESSAGE`, `NOT_FOUND`), `safeParse` with
`errForm(STUDIO_FORM_INVALID_MESSAGE, parsed.error, "VALIDATION")`, a `Done<"sessionId"> | Refused<...>` outcome from one
transaction, `STUDIO_SAVE_FAILED_MESSAGE` in the catch, then log, revalidate and return. Private helpers:

```ts
type SpecialDb = Pick<typeof prisma, "$executeRaw" | "$queryRaw" | "classType" | "instructor" | "demoSession" | "classSession">;
type SpecialInput = z.infer<typeof specialFormSchema>;

/**
 * Locks a special and reads it: the studio lock, then the row lock booking takes, so a booking made just before counts. A weekly
 * session's id, another demo's and a made-up one are all "gone". `now` is read after the locks.
 */
async function lockSpecial(db: SpecialDb, demoSessionId: string, sessionId: string) {
	await lockStudio(db, demoSessionId);
	await lockSessions(db, demoSessionId, [sessionId]);
	const now = new Date();
	const special = await db.classSession.findFirst({
		where: { id: sessionId, demoSessionId, weeklySlotId: null },
		select: {
			title: true,
			startsAt: true,
			endsAt: true,
			capacity: true,
			classTypeId: true,
			instructorId: true,
			cancelledAt: true,
			_count: { select: { bookingDogs: true, waitlistEntries: true } },
		},
	});
	const refuse = (reason: string, response: ResponseError): Refused<ResponseError> => ({ ok: false, reason, response });
	if (!special) return refuse("gone", err(SPECIAL_GONE_MESSAGE, "NOT_FOUND"));
	if (special.cancelledAt) return refuse("cancelled", err(SPECIAL_CANCELLED_MESSAGE, "CONFLICT"));
	if (special.startsAt.getTime() <= now.getTime()) return refuse("started", err(SPECIAL_STARTED_MESSAGE, "CONFLICT"));
	return { ok: true as const, special, now };
}

/** The start and end the form asks for. */
function timesOf(data: SpecialInput): { startsAt: Date; endsAt: Date } {
	const startsAt = londonWallClockToUtc(data.date, data.startTime);
	return { startsAt, endsAt: new Date(startsAt.getTime() + data.durationMinutes * 60_000) };
}
```

`checkSpecial(db, demoSessionId, data, now, exceptSessionId?)` runs under the studio lock and returns
`{ ok: true, write }` or a `Refused<SpecialFormResponse>`. In this order:

1. Class type live in this demo, else `fieldRefusal({ classTypeId: SLOT_CLASS_INVALID_MESSAGE })`
2. Instructor in this demo (select `id`, `name`), else `fieldRefusal({ instructorId: SLOT_INSTRUCTOR_INVALID_MESSAGE })`
3. `endsByMidnight(data.startTime, data.durationMinutes)`, else `fieldRefusal({ startTime: SPECIAL_PAST_MIDNIGHT_MESSAGE })`
4. `startsAt` after `now`, else `fieldRefusal({ date: SPECIAL_PAST_MESSAGE })`
5. `startsAt` not after `sessionWindowEnd(createdAt)` (read the demo's `createdAt` as `slots.ts` does), else
   `fieldRefusal({ date: specialWindowMessage(windowEnd) })`
6. No clash, else `fieldRefusal({ startTime: specialClashMessage(instructor.name, sessionName(clash), clash.startsAt, clash.endsAt) })`:

   ```ts
   // Any overlap with a session the instructor is running, weekly or special. Strict on both sides, so sessions may touch.
   const clash = await db.classSession.findFirst({
   	where: {
   		demoSessionId,
   		instructorId: instructor.id,
   		cancelledAt: null,
   		startsAt: { lt: endsAt },
   		endsAt: { gt: startsAt },
   		...(exceptSessionId ? { id: { not: exceptSessionId } } : {}),
   	},
   	orderBy: [{ startsAt: "asc" }, { id: "asc" }],
   	select: { title: true, startsAt: true, endsAt: true, classType: { select: { name: true } } },
   });
   ```

`write` is `{ title, note, classTypeId, instructorId, startsAt, endsAt, capacity }`.

The actions:

- `createSpecial(_prev, formData): Promise<SpecialFormResponse>`: `lockStudio`, then `const now = new Date()`; count
  `{ demoSessionId, weeklySlotId: null, cancelledAt: null, startsAt: { gt: now } }` and refuse at `MAX_UPCOMING_SPECIALS` with
  `err(SPECIAL_CAP_MESSAGE, "CONFLICT")`; `checkSpecial`; create the row with `demoSessionId` and `write`.
- `updateSpecial(sessionId, _prev, formData): Promise<SpecialFormResponse>`: `lockSpecial`. If `countsAsBooked(special._count)`:
  compare the form with the row (`startsAt` and `endsAt` by `getTime()`, `classTypeId`, `instructorId`, `capacity`). Any difference
  is refused, reason `"booked"`, `err(SPECIAL_BOOKED_MESSAGE, "CONFLICT")`, and nothing is written; no difference updates `title`
  and `note` only. If nobody is booked: `checkSpecial(..., sessionId)`, then update the row with `write`.
- `updateSpecialText(sessionId, _prev, formData): Promise<SpecialFormResponse>`: parses with `specialTextSchema`, `lockSpecial`, updates
  `title` and `note`, booked or not.
- `removeSpecial(sessionId): Promise<ActionResponse>`: `lockSpecial`; refuse with `err(SPECIAL_BOOKED_REMOVE_MESSAGE, "CONFLICT")` when
  `countsAsBooked`; delete the row; answer `specialRemovedMessage(special.title ?? "")`.

After a success: `revalidateStudio()`, and for update and remove also `revalidatePath` of `ACCOUNT_PATH`,
`adminSessionPath(sessionId)` and `bookSessionPath(sessionId)`. After a refusal, see step 12: Kit asked in review for every refusal
to refresh the list, which replaces the "only when booked" rule first built here.

Done when: checks pass.

### 6. Booking refuses a special that changed after its page was shown
Files: `lib/bookings/booking-rules.ts`, `lib/bookings/booking-copy.ts`, `app/actions/bookings.ts`, `lib/dal/bookings.ts`,
`app/book/_components/BookingPanel.tsx`, `app/book/[id]/page.tsx` (change)

`booking-rules.ts`: add `| { kind: "changed" }` to `BookingProblem`, and:

```ts
/** The hidden booking form field that carries specialDetailsKey as the page showed it. */
export const SHOWN_DETAILS_FIELD = "shownDetails";

/**
 * When, what and with whom a special is. The booking form sends the one it showed: an admin can move a special until someone
 * books it, and a booking made from the old page must not land in the moved session.
 */
export function specialDetailsKey(session: { startsAt: Date; endsAt: Date; classTypeId: string; instructorId: string }): string {
	return [session.startsAt.toISOString(), session.endsAt.toISOString(), session.classTypeId, session.instructorId].join("|");
}
```

`problemCopy`: `case "changed": return { tone: "error", title: "This session has changed.", body: "Nothing was booked. Check the details above, then book again if they suit you." };`

`bookSession`: read `const shown = formData.get(SHOWN_DETAILS_FIELD);` beside the dog ids. Select `classTypeId` and `instructorId`
too. Directly after the "started" check, before `settleSession`:

```ts
// Only specials can be moved in place. A form without the field (none of ours) isn't held to it.
if (classSession.title && typeof shown === "string" && shown !== specialDetailsKey(classSession)) {
	return { kind: "refused", problem: { kind: "changed" } };
}
```

The existing `refuse` re-renders the page, so the form then carries the new details. Joining a waitlist and claiming a hold need
no check: both need a dog already in the session, and then its details can't change.

`lib/dal/bookings.ts`: `BookingSession` gains **optional** `special?: { title: string; note: string | null; detailsKey: string }`.
`findBookingSession` selects `title`, `note` and `instructorId`, and adds `special` when `title` is set.

`BookingPanel`: an **optional** prop `shownDetails?: string`. In the booking form (not the waitlist form), first child:
`{shownDetails ? <input type="hidden" name={SHOWN_DETAILS_FIELD} value={shownDetails} /> : null}`. The page passes
`shownDetails={session.special?.detailsKey}`.

Done when: checks pass, and with a special's booking page open, moving it as the admin and then pressing Confirm booking shows "This
session has changed.", the new time in the summary, and no booking.

### 7. Special badge, timetable cards and the Special sessions section
Files: `components/SpecialBadge.tsx` (new); `components/ui/Badge.tsx` (comment), `app/timetable/_components/SessionCard.tsx`,
`app/timetable/page.tsx` (change)

`SpecialBadge`, like `CancelledBadge`: `<Badge tone="info">Special</Badge>`, with the comment "Marks a one-off special session,
wherever it is shown. Always the word, never colour alone." Add "a special session (info)" to `Badge`'s comment.

`SessionCard`:

- New **optional** prop `detailed?: boolean`: "In the Special sessions section: the card also shows its date and its note."
- `const name = shownSessionName(session);` replaces `session.classType.name` in `context` and the `h3`. The `h3` gains
  `wrap-anywhere`: a title can be one long word, and week cards are narrow at `xl`.
- With `detailed`, the time line starts with `{dayLabel}, ` ("Sun 3 Jan, 15:00 – 16:30").
- For a special, directly under the `h3`: `<p className="text-sm text-ink-muted">{session.classType.name}</p>`.
- `SpecialBadge` first in the badge row, for a special, cancelled or not.
- With `detailed` and a note, before the button: `<p className="text-sm wrap-anywhere whitespace-pre-line">{session.special.note}</p>`.

`app/timetable/page.tsx`:

```ts
const shown = classSlug ? sessions.filter((s) => s.classType.slug === classSlug) : sessions;
const week = buildWeek(shown, now);
// Every running, upcoming special, soonest first. One in the next seven days is on its day in the week as well.
const specials = shown.filter((s) => s.special && !s.cancelled && s.startsAt.getTime() > now.getTime());
```

The summary, with `plural` from `lib/bookings/booking-copy`: `Showing ${plural(total, "session", "sessions")}`, then
` and ${plural(specials.length, "special session", "special sessions")}` when there are any, then ` for ${className}` when filtered.
`total` stays the week's count.

Directly after `<TimetableSummary>`, whatever the week shows (so it also sits above the empty states):

```tsx
{specials.length > 0 ? (
	<section aria-labelledby="special-sessions" className="mb-10">
		<h2 id="special-sessions" className="mb-3.5 text-xl">
			Special sessions
		</h2>
		<div className="grid gap-3 md:grid-cols-2">{/* a SessionCard per special */}</div>
	</section>
) : null}
```

Each card gets the props the week's cards get, plus `detailed` and `dayLabel={shortDateLabel(londonDateOf(session.startsAt))}`.
One column at 375px, two from `md` up (Kit's choice in review, `feedback.md` request 12; first built with three from `xl`).

Done when: checks pass; signed out, `/timetable` shows The Long Lie Down above the week with its date, note, Special badge and 3
spots left, and Book leads through sign-in to its page; the Doga filter hides the section.

### 8. The booking page
Files: `app/book/[id]/page.tsx`, `app/book/_components/BookingSummary.tsx` (change)

- `BookingSummary`: the heading is `shownSessionName(session)` with `wrap-anywhere`, and its wrapping `div` gains `min-w-0`. For a
  special the eyebrow reads "Special session" instead of "Class"; under the heading comes
  `<p className="text-sm text-ink-muted">{session.classType.name}</p>`; and the note, when there is one, sits between the heading row
  and the `dl` as `<p className="mt-3 wrap-anywhere whitespace-pre-line">`.
- The page: `HeldSpotPanel`'s `context` uses `shownSessionName(session)`. Everything else keeps the class type's name on purpose:
  `alternatives`, and the `className` props of both panels, are about the class ("Other Senior Dog Gentle Stretch sessions").

Done when: checks pass, and the seeded special's page shows its title, class, note and 15:00 to 16:30.

### 9. The admin week and session page
Files: `lib/dal/admin.ts`, `app/admin/_components/AdminSessionLink.tsx`, `app/admin/_components/AdminHeader.tsx`,
`app/admin/sessions/[id]/page.tsx` (change)

- `lib/dal/admin.ts`: `AdminWeekSession` gains **optional** `special?: { classTypeName: string }`, and `AdminSessionDetail`
  **optional** `special?: { classTypeName: string; note: string | null }`. Both reads select `title` (the detail also `note`), set
  `className: sessionName(session)`, and add `special` when `title` is set.
- `AdminSessionLink`: for a special, `<SpecialBadge />` directly after the name in the first row, and under that row
  `<span className="text-ink-muted">{session.special.classTypeName}</span>`. The link gains `wrap-anywhere`.
- `AdminHeader`: a new optional prop `details?: ReactNode` ("Shown under the lead"), rendered after the lead in the same `div`; the
  `h1` gains `wrap-anywhere`.
- The session page passes, for a special:

  ```tsx
  details={
  	session.special ? (
  		<div className="mt-2 grid gap-2">
  			<p className="flex flex-wrap items-center gap-2 text-sm text-ink-muted">
  				<SpecialBadge />
  				{session.special.classTypeName}
  			</p>
  			{session.special.note ? <p className="max-w-2xl wrap-anywhere whitespace-pre-line">{session.special.note}</p> : null}
  		</div>
  	) : undefined
  }
  ```

  The title, metadata and cancel dialog already use `className`.

Done when: checks pass, and paging the admin timetable to the special's week shows it with its badge, linking to a page with its
title, class and note.

### 10. The Special sessions tab
Files: `app/admin/classes/_components/{SpecialsPanel,SpecialEditor,SpecialForm,RemoveSpecialButton}.tsx` (new);
`lib/dal/admin.ts`, `app/admin/classes/page.tsx`, `components/ui/Tabs.tsx` (change)

`lib/dal/admin.ts` (both start with `adminScope()`):

```ts
export type AdminSpecial = {
	id: string;
	title: string;
	note: string | null;
	startsAt: Date;
	endsAt: Date;
	capacity: number;
	bookedDogs: number;
	/** A dog is booked, held or waiting: only the title and note can change, and it can't be removed. */
	locked: boolean;
	classType: { id: string; name: string };
	instructor: { id: string; name: string };
};

/** Running, upcoming specials, soonest first. */
export async function listAdminSpecials(now: Date): Promise<AdminSpecial[]>;

/** The dates a special can be on, as "YYYY-MM-DD": today to the end of the demo's own window. The action has the final say. */
export async function getSpecialDateRange(now: Date): Promise<{ min: string; max: string }>;
```

`listAdminSpecials`: `where: { demoSessionId, weeklySlotId: null, cancelledAt: null, startsAt: { gt: now } }`, ordered by
`startsAt` then `id`; `locked` is `countsAsBooked(_count)`; `title: row.title ?? ""` (the check constraint means it is never null).
`getSpecialDateRange`: `calendarDateKey(londonDateOf(...))` of `now` and of `sessionWindowEnd(createdAt)`.

`page.tsx`: `await connection();` and `const now = new Date();` after the gate, as `app/admin/page.tsx` does; both reads join the
`Promise.all`. `initialTab` is `"schedule"` or `"specials"` when `params.tab` is that, else `"types"`. Third item:
`{ id: "specials", label: "Special sessions", panel: <SpecialsPanel ... /> }`.

`Tabs`: three tabs wrap onto two rows at 375px, where a full pill cuts the corners. Add `max-sm:rounded-xl` to the tablist's
classes.

`SpecialsPanel` follows `SchedulePanel`: `h2` "Special sessions", then the Add button. Class choices are `id`, `name`,
`durationMinutes` and `capacity`. Table columns: When (`shortWhenLabel(startsAt, endsAt)`, `tabular-nums`), Title (a `Link` to
`adminSessionPath(id)`, `font-semibold wrap-anywhere`), Class, Instructor, Booked (`3/8`, `tabular-nums`), Actions (screen reader
only; the Edit button). Empty: `EmptyState` with `CalendarIcon`, title "No special sessions", text "Add one for a one-off class or
event."

`SpecialEditor` follows `SlotEditor`: the triggers are "Add special session" with `PlusIcon`, and "Edit" with the title as screen
reader text; the dialog titles are "Add special session" and "Edit special session".

`SpecialForm` follows `SlotForm` for its state, notice, focus, error summary and failure alert (ids prefixed `special-`):

- Values are strings. For an edit: `date` is `calendarDateKey(londonDateOf(startsAt))`, `startTime` is `formatLondonTime(startsAt)`,
  `durationMinutes` is `(endsAt - startsAt) / 60_000`. For an add: empty title, note and date, `"09:30"`, the first class with its own
  length and capacity, and the first instructor.
- `const locked = special?.locked ?? false;`, read from the prop on every render, so the form follows a booking that lands while it is
  open. The action is `createSpecial`; for an edit, `updateSpecialText` when locked, else `updateSpecial`.
- Fields, in order: Title (`Field`, required), Note (`TextArea`, optional). Then, unless locked: Class and Instructor (`Select`, two
  columns from `sm`), Date (`Field type="date"` with `min` and `max` from the range) and Start time (as in `SlotForm`), Length
  (minutes) and Capacity (`Field inputMode="numeric"`, as in `ClassTypeForm`). When locked, `SPECIAL_LOCKED_HINT` replaces them as
  `<p className="text-sm text-ink-muted">`.
- Changing Class also sets `durationMinutes` and `capacity` to that class's.
- With no class types and not locked, show `SLOT_NO_CLASS_TYPE_MESSAGE` and disable submit.
- Submit reads "Add special session" / "Adding…" or "Save" / "Saving…" and is disabled while pending. Then Cancel, and for an edit
  that isn't locked, `RemoveSpecialButton`.

`RemoveSpecialButton` follows `RemoveSlotButton`, calling `removeSpecial`: title `Remove ${title}?`, confirm "Remove special
session", cancel "Keep special session", body "It is deleted and leaves the timetable. This cannot be undone."

Done when: checks pass; as the admin, adding a special for tomorrow flashes "Special session added." and it shows on both timetables;
once Biscuit is booked its form offers only Title and Note and no Remove; a seventh is refused.

### 11. Docs
Files: `docs/data-model.md`, `docs/engineering-conventions.md` (change)

- `data-model.md`: `ClassSession` can be a special (no slot, own title, note, capacity and end; the check constraint;
  `templateSlug`). A "Special sessions" section under Admin edits: the locks, what can change before and after a dog is booked, the
  limit of 6, the window, the instructor clash, and that class type and slot edits never touch one but an upcoming one blocks
  removing its class type. Creation also makes the template's special, 8 to 14 days ahead. Under Bookings: the "session has changed"
  refusal.
- `engineering-conventions.md`: one bullet: name a session with `sessionName` (or `shownSessionName` in a page), never
  `classType.name`, and expect `weeklySlot` to be null.

Then run `npm run test:silent`. The only failures should be in tests listed in the table at the top.

Done when: checks and `npm run format:check` pass.

### 12. A refused change or removal refreshes the list and keeps its message
Files: `app/actions/studio/specials.ts`, `lib/admin/studio-rules.ts`, `app/admin/classes/_components/SpecialEditor.tsx`,
`app/admin/classes/_components/SpecialForm.tsx`, `app/admin/classes/_components/RemoveSpecialButton.tsx`, `docs/data-model.md`
(change)

Builds request 7 in `feedback.md` (tick it with this step). The other requests need no plan step: build them from `feedback.md`.

Once the list refreshes, a special that is gone, started or cancelled leaves the table and takes its open dialog with it, so its
message goes to the admin notice above the tabs. A booked special stays in the table, so its dialog stays open and shows the
message.

**`specials.ts`:** in `updateSpecial`, `updateSpecialText` and `removeSpecial`, the `if (!outcome.ok)` block calls
`revalidateStudio()` for every reason, between the `log.warn` and the `return`. In `updateSpecial` this replaces the
`if (outcome.reason === "booked")` line and its comment. Put this comment above the call in `updateSpecial` only:

```ts
// The list the admin acted on is out of date: refresh it, so a special that is gone, started or cancelled leaves it and an
// open form for one that is now booked switches to title and note only.
```

`createSpecial`, invalid fields (`errForm`), a malformed id and the `catch` blocks stay as they are.

**`studio-rules.ts`**, after `SPECIAL_BOOKED_REMOVE_MESSAGE`:

```ts
const SPECIAL_LEFT_LIST_MESSAGES: readonly string[] = [SPECIAL_GONE_MESSAGE, SPECIAL_STARTED_MESSAGE, SPECIAL_CANCELLED_MESSAGE];

/**
 * Whether a refusal means the special has left the Special sessions list. Its edit dialog goes with its row, so the message has
 * to be shown outside the dialog.
 */
export function specialLeftList(message: string): boolean {
	return SPECIAL_LEFT_LIST_MESSAGES.includes(message);
}
```

**`SpecialEditor.tsx`:** import `flushSync` from `react-dom` and pass the form
`onDone={closeDialog}`:

```tsx
// Closed at once, not batched with the notice that follows: the page behind an open modal is inert, so the notice couldn't
// take focus. Does nothing when the row, and this editor with it, has already gone.
function closeDialog() {
	flushSync(() => setOpen(false));
}
```

`Dialog`'s own `onClose` keeps `() => setOpen(false)`: it runs inside the dialog's effect, where `flushSync` isn't allowed.

**`SpecialForm.tsx`:**

- Import `specialLeftList`. Add, before `useActionState`:

  ```tsx
  // A removal refused because a dog is in. The dialog stays open and shows it in place of the last save's errors.
  const [removeRefusal, setRemoveRefusal] = useState<string | null>(null);
  ```
- The first line of the `useActionState` callback, before the first `await`, is `setRemoveRefusal(null);`, so a new save's result
  replaces the message. Change nothing in how the form submits.
- In the same callback, extend the result handling:

  ```tsx
  if (result.ok) {
  	showNotice("success", result.message);
  	onDone();
  } else if (specialLeftList(result.message)) {
  	// The refreshed list no longer has this row, so the message is shown on the page. Close first, so it can take focus.
  	onDone();
  	showNotice("error", result.message, { focus: true });
  }
  return result;
  ```
- After `failure`, add `const alertMessage = removeRefusal ?? failure?.message;`. The error area becomes: the `ErrorSummary` when
  `!removeRefusal && fieldErrors.length > 0`, else the `AlertBanner` with `title={alertMessage}` when `alertMessage` is set, else
  `null`. The banner's other props don't change.
- Under the existing focus effect, add a second one:

  ```tsx
  useEffect(() => {
  	if (removeRefusal) alertRef.current?.focus();
  }, [removeRefusal]);
  ```
- Pass `onBooked={setRemoveRefusal}` to `RemoveSpecialButton`.

**`RemoveSpecialButton.tsx`:** add the prop `onBooked: (message: string) => void`, import `SPECIAL_BOOKED_REMOVE_MESSAGE`, and in
`onConfirm`, directly after the `await`:

```tsx
if (!result.ok && result.message === SPECIAL_BOOKED_REMOVE_MESSAGE) {
	// The special is still in the list: its form stays open, now with title and note only, and shows why.
	onBooked(result.message);
	return;
}
```

Every other result closes the dialog and shows the notice, as now. Update the component's comment: "The result closes the dialog
and shows as a notice that takes focus, except when a dog is booked, held or waiting: then the form stays open and shows it."

**`data-model.md`**, Special sessions, at the end of the "Before a dog is booked" bullet: "Every refused change or removal
refreshes the admin's list."

Done when: checks pass. With a special's edit dialog open in one tab: cancel it in another tab, then Save, and the dialog closes,
the row is gone and "This special session was cancelled, so it can't be changed." shows above the tabs with focus. Book a dog into
another as the owner, then Remove, and the dialog stays open with title and note only, shows the "can't be removed" message with
focus, and the row's booked count is up to date.

### 13. The admin forms keep their form action and cancel React's reset
Files: `lib/site/form-without-reset.ts` (new); `app/admin/classes/_components/SpecialForm.tsx`,
`app/admin/classes/_components/SlotForm.tsx`, `app/admin/classes/_components/ClassTypeForm.tsx` (change)

Steps 13 and 14 build requests 15 to 18 in `feedback.md`. They don't conflict: a form can have a function `action` (so React holds
an early save) and still not be reset, because React's reset after an action is an ordinary `reset` event that can be cancelled.
So `onSubmit` with `startTransition` goes, in all four forms.

`form-without-reset.ts`:

```ts
import type { SyntheticEvent } from "react";

/**
 * Props for a `<form>` that keeps what was entered when a save is refused. React resets an action form after every submit, which
 * puts selects, checkboxes and radios back to how they started even when they are controlled, so the reset is cancelled.
 *
 * Keep the function `action`, not `onSubmit`: React holds a submit made before the page is ready and runs the action later. With
 * only `onSubmit`, the browser would send the fields in the URL and reload.
 */
export function formWithoutReset(send: (formData: FormData) => void) {
	return {
		action: send,
		onReset: (event: SyntheticEvent<HTMLFormElement>) => event.preventDefault(),
	};
}
```

In each of the three forms:

- Replace the whole `onSubmit={...}` prop with `{...formWithoutReset(dispatch)}`. `noValidate` and `className` stay.
- Delete the "Not a form action: ..." comment above the `<form>`: the helper holds the reason.
- Remove `startTransition` from the `react` import and import `formWithoutReset` from `@/lib/site/form-without-reset`.

Change nothing else in them. The `useActionState` callbacks stay as they are.

Done when: checks pass, and `npx vitest run --reporter=dot __tests__/unit/app/admin` passes, including the tests that a refused save
keeps the selects and the owner-attends box. If one of those fails, the reset isn't being cancelled: log a `plan problem` and stop,
don't go back to `onSubmit`.

### 14. A dog saved before the page is ready is held, and keeps what was typed
Files: `app/dogs/_components/DogForm.tsx`, `docs/engineering-conventions.md` (change)

Unlike the admin dialogs, this form is in the server's HTML, so it can be filled in and submitted before React has started. React then
runs the action with the submitted `FormData`, but `values` still holds what the page opened with, and the next render would write
that over the typed text. So the save first copies the submitted fields into `values`.

- Imports: `flushSync` from `react-dom`, and `formWithoutReset`. Keep `startTransition`: removing a dog still uses it.
- Below `differs`, add:

  ```tsx
  /** The fields as submitted, untrimmed, so the form can go on showing exactly what was typed. */
  function submittedValues(formData: FormData): DogFormValues {
  	const text = (name: string) => {
  		const value = formData.get(name);
  		return typeof value === "string" ? value : "";
  	};
  	return {
  		name: text("name"),
  		breed: text("breed"),
  		ageYears: text("ageYears"),
  		notes: text("notes"),
  		avatar: Number(text("avatar")),
  	};
  }
  ```
- Below `update`, inside the component, add:

  ```tsx
  function save(formData: FormData) {
  	// A save made before the page was ready arrives here with values React never saw typed. Take them on at once, before the
  	// pending state renders, or that render would put the opening values back in the fields.
  	flushSync(() => {
  		setValues(submittedValues(formData));
  		setLastIntent("save");
  	});
  	dispatch({ kind: "save", formData });
  }
  ```

  `flushSync` must come before `dispatch`, and both setters must be inside it. No `startTransition`: React already runs a form action in one.
- Replace the form's `onSubmit={...}` prop with `{...formWithoutReset(save)}` and delete the "Not a form action: ..." comment above it.
- Replace the comment above `const [values, setValues]` with: "Controlled, so the unsaved-changes guard can compare them with what the
  page opened with. formWithoutReset keeps them, the avatar included, after a refused save."

`engineering-conventions.md`, one bullet at the end: "**Forms with a select, checkbox or radio:** spread `formWithoutReset`
(`lib/site/form-without-reset.ts`) on the `<form>`, so a refused save doesn't put them back to how they started. Never use `onSubmit`
alone: before the page is ready it sends the fields in the URL. A form in the server's HTML also copies the submitted values into its
state first, as `DogForm` does."

Tick requests 15, 16, 17 and 18 in `feedback.md` with this step.

Done when: checks pass, `npx vitest run --reporter=dot __tests__/unit/app/dogs` passes, including the test that a refused save keeps the
chosen avatar, and `grep -rn "onSubmit" app/dogs app/admin/classes` finds nothing. As in step 13, if the avatar test fails, log a
`plan problem` and stop.
Log one `tests needed` line for the early save (see "Early save" under the tests).

## Behaviour the tests must cover

Fix the tests in the table under "Existing tests this plan changes on purpose" first.

**Access and scope (integration):** all four actions refuse signed out, owner and expired demo before any database work. Another demo's
special, class type or instructor behaves as missing. A weekly session's id is refused by update, text update and remove.

**Adding:** the row stores its own length and capacity. Title 1 to 60, note to 300, control characters refused, an empty note stored
as null, line breaks in the note kept. Length, capacity and start limits; ending by 23:59. A past start; the last allowed minute of
the window and the one after it; either side of a clock change. A seventh is refused; cancelled and started ones don't count;
parallel adds at 5 end at 6. A repeated add is refused by the clash.

**Instructor clash:** overlap with a weekly session and with a special; touching sessions allowed; cancelled ones ignored; an edit
doesn't clash with itself; another instructor or demo is fine.

**Editing and removing:** an unbooked one changes fully and is deleted. With a dog booked, waiting or held, a changed date, time,
class, instructor, length or capacity is refused and nothing changes, while title and note save. Started and cancelled ones refuse
everything.

**Races, holding the row lock as the existing tests do:** a booking just before an edit or a removal wins and the admin is refused. An
edit just before a booking gives "This session has changed." and no booking. A removal just before a booking gives the gone message.

**Names:** the title appears in the confirmation, both cancellation emails, the session cancelled email, spot held and hold ended
emails, flashes, My bookings (upcoming, waitlist, past), the booking page and the admin pages. Weekly sessions keep the class name.
Emails never include the note. A title with HTML in it is escaped.

**Class types:** capacity and length edits leave specials alone and aren't blocked by them. Removal is refused with a running, upcoming
special, and archives behind started or cancelled ones. Slot edits never touch a special.

**Template:** the special is on the Sunday 8 to 14 days ahead for every weekday of creation, 15:00 to 16:30, with 5 regulars and 3
spots left, the same signed in and out. It goes with the purge.

**Links:** `/book?special=long-lie-down` lands on the demo's special, also when its title or date changed; it is a 404 when removed,
unknown or repeated, and in a demo without one; signed out it returns through sign-in.

**Timetable:** the section's order, date, note and filter; no section when there are none; a special in the next seven days in both
places, without its note in the week; a cancelled one only on its day; the section above both empty states; the announcement with and
without specials, singular and plural.

**Booking page:** specials are never listed under other sessions; a full or cancelled special offers the class's weekly ones.

**Tab and form:** contents, order and empty state; picking a class fills length and capacity; the locked form; the error summary;
submit disabled while pending. **Accessibility:** the third tab, its dialog, the timetable section and a special's booking page.

**Refusals (step 12):** update, text update and remove each revalidate `/admin/classes` when refused as gone, started or cancelled;
update also when booked or refused on a field (a clash, say), and remove when booked. In the form, a save or removal refused as
gone, started or cancelled closes the dialog and shows the message as a notice with focus, also when the row has already gone from
the list. A booked refusal, of a save or a removal, keeps the dialog open with the message in it, and the form switches to title
and note when the list refreshes. A save after a refused removal replaces its message. Any other refused save keeps the dialog open.

**Refused saves (steps 13 and 14):** the existing tests that a refused save keeps the selects, the owner-attends box and the avatar still
pass unchanged. After a refused removal of a dog, a save shows the save button as busy, not Remove.

**Early save (step 14):** needs a real browser, because React's holding script doesn't run in jsdom: a Playwright test beside the
signed-in ones in `__tests__/a11y/`. Hold back the page's scripts (`page.route` on `/_next/static/**/*.js`) and open `/dogs/new`
without waiting for load. Type a name, notes and an age the server refuses, pick another avatar and press Add dog. The URL gains no
query string. Release the scripts: the error summary appears, and the name, notes, age and avatar are all as entered. Fix the fields and
save: the dog is added with that avatar. A second case with valid fields: the held save adds the dog without another press.

## Out of scope

As in `description.md`: specials without a class type, repeating or copying one, moving a booked one, emailing owners about edits,
announcing specials anywhere else, and paging the public timetable. Also: a link to the new tab from the admin timetable's header, and
a loading skeleton for the section.

## Assumptions

- A booking made from a page that shows a special's old date, time, class or instructor is refused with "This session has changed."
  `description.md` says a racing booking never ends up in a changed session, but gives no message for it.
- The seeded special's row stores a `templateSlug`, which the description's Data section doesn't list. Without it the link would have to
  match on the title, which the admin can change.
- The note keeps its line breaks, as the other multi-line fields do.
- "Booked, held or waiting" counts a lapsed hold until the five-minute job ends it, as slot edits already do.
- The add form starts at 09:30 with no date chosen. The booking page's small heading reads "Special session" instead of "Class".
- "Every refusal" in request 7 means every refusal decided against the saved special. Invalid fields, a malformed id and a server
  error don't refresh the list: nothing was learned about it.
- Request 7's "a booked refusal keeps the dialog open" covers a refused removal too, which used to close it and show a notice.
- Steps 13 and 14 rest on reading the source of the installed React, not on a browser run: its reset after an action fires a `reset`
  event that `onReset` can cancel, and it holds an early submit of a form with a function `action`. The existing refused-save tests check
  the first, the new browser test the second.
- An early save keeps the fields as they were when Save was pressed. Anything typed after that press and before the page is ready is
  not kept.
- An edit to an unbooked special repeats every check, so if a weekly slot has since moved onto its time, even a title change is refused
  until the clash is resolved.
