# Admin timetable: plan

## Approach

The admin half of the demo is built on the studio rows each demo already owns. Reads go through a new admin DAL
(`lib/dal/admin.ts`, scoped by the session's `demoSessionId`, throwing without an admin like `lib/dal/bookings.ts`),
writes through Server Actions in `app/actions/studio/` and `app/actions/attendance.ts`, each starting with
`requireAdmin()`. Every studio write runs in one transaction that first takes a per-demo advisory lock
(`studio:<demoSessionId>`), so caps, the unique live name and the instructor clash are check-then-write under a lock
(standards §5), and then takes `FOR UPDATE` locks on the class sessions it touches, the same row locks
`bookSession` takes, so a booking and an edit can't interleave. Sessions are regenerated with the existing
`generateOccurrences`, run from the demo's own creation time, so an edited or new slot fills exactly the demo's
original 28-day window, and only occurrences after now are kept. Demo creation gains one past occurrence per slot
(the 7 days before creation), which the existing regulars fill already fills, and then marks attendance. Archiving is
a nullable `archivedAt` on `ClassType` and `WeeklySlot`; only lists filter on it, so kept sessions keep showing
everywhere. UI is the existing kit plus three small additions: a form `Dialog`, `Tabs`, and an `error` prop on
`Select`. Forms in dialogs return `ok(message)` instead of redirecting (a redirect to the same page would leave the
dialog open), and the page shows the flash from a small client notice context.

## Changes at a glance

- Data model: enum `Attendance` (`PRESENT`, `ABSENT`); `BookingDog.attendance Attendance?` and
  `BookingDog.attendanceMarkedAt DateTime?`; `ClassType.archivedAt DateTime?`; `WeeklySlot.archivedAt DateTime?`.
  Migration `admin_timetable` (step 1). `docs/data-model.md` updated (step 16).
- Dependencies: none
- Routes, actions and components:
  - New routes: `app/admin/classes/page.tsx`, `app/admin/sessions/[id]/page.tsx`, `app/admin/error.tsx`
  - Changed routes: `app/admin/page.tsx` (the week view), `app/admin/layout.tsx` (live region), `app/classes/page.tsx`
    (hides an empty "For" row)
  - New actions: `app/actions/studio/class-types.ts` (`createClassType`, `updateClassType`, `removeClassType`),
    `app/actions/studio/slots.ts` (`createSlot`, `updateSlot`, `removeSlot`), `app/actions/attendance.ts`
    (`markAttendance`)
  - New DAL: `lib/dal/admin.ts`. Changed DAL: `lib/dal/studio.ts` (`listClassTypes` lists live rows only)
  - New pure modules: `lib/admin/paths.ts`, `lib/admin/studio-rules.ts`, `lib/admin/slug.ts`, `lib/admin/week.ts`,
    `lib/admin/class-type-form.ts`, `lib/admin/slot-form.ts`, `lib/studio/weekdays.ts`; server-only
    `lib/admin/studio-locks.ts`
  - Changed studio modules: `lib/studio/template.ts` (past-week absences), `lib/studio/generate-sessions.ts`
    (`generatePastWeekOccurrences`, `upcomingOccurrences`), `lib/studio/clone-template.ts` (past week, attendance),
    `lib/demo/create-demo-session.ts`, `lib/prisma.ts` (re-export `Attendance`)
  - New components: `components/ui/Dialog.tsx`, `components/ui/Tabs.tsx`, `app/admin/_components/AdminHeader.tsx`,
    `app/admin/_components/AdminSessionLink.tsx`, `app/admin/_components/WeekPager.tsx`,
    `app/admin/sessions/[id]/_components/AttendanceToggle.tsx`, and in `app/admin/classes/_components/`:
    `AdminNotice.tsx`, `ClassTypesPanel.tsx`, `ClassTypeEditor.tsx`, `ClassTypeForm.tsx`, `RemoveClassTypeButton.tsx`,
    `SchedulePanel.tsx`, `SlotEditor.tsx`, `SlotForm.tsx`, `RemoveSlotButton.tsx`
  - Changed components: `components/ui/Select.tsx` (`error`), `components/ui/DataTable.tsx` (`captionHidden`),
    `components/ui/Dialog.tsx` (step 18: ignores a nested dialog's close),
    `components/NavLinks.tsx` (longest match is current), `app/globals.css` (`booked-meter` utility),
    `lib/site/navigation.ts` (admin nav)
  - Removed: `components/SignedInLead.tsx` (only the old admin page used it; no tests cover it)
- Exceptions to the gate: none

## Build order

### 1. Data model and migration

Files: `prisma/schema.prisma` (change), `prisma/migrations/<timestamp>_admin_timetable/migration.sql` (new, generated),
`lib/prisma.ts` (change)

In `schema.prisma`:

- Add, after the `Weekday` enum:

  ```prisma
  // A booked dog's attendance at a session that has started (admin-timetable). Null on BookingDog means unmarked.
  enum Attendance {
    PRESENT
    ABSENT
  }
  ```

- `BookingDog`: add, after `dog`:

  ```prisma
    // Marked by the studio admin once the session has started. Null until marked, and again if the mark is cleared.
    attendance         Attendance?
    // When the current mark was made. Null whenever attendance is null.
    attendanceMarkedAt DateTime?
  ```

- `ClassType` and `WeeklySlot`: add, before `createdAt`:

  ```prisma
    // Set instead of deleting when sessions still reference the row (admin-timetable), so kept sessions keep their class
    // (or slot). Archived rows are hidden from every list and choice and don't count toward the caps; live means null.
    archivedAt      DateTime?
  ```

- Update the `ClassSession` comment's last clause to: `(admin-timetable regenerates only upcoming unbooked sessions)`,
  and the `Booking.classSessionId` comment to say admin edits only ever delete unbooked sessions.

Start the databases (`docker compose --env-file .env.local up -d`), then run
`npx prisma migrate dev --name admin_timetable`. The generated SQL must be only: `CREATE TYPE "Attendance"`, two
`ADD COLUMN`s on `BookingDog`, one on `ClassType`, one on `WeeklySlot`. Do not edit an older migration.

In `lib/prisma.ts` change the enum re-export to `export { Attendance, LoginAttemptKind, Role, Weekday } from "@/generated/client/enums";`.

Done when: the migration folder exists with only those statements, `npx prisma migrate status` is up to date and
`npm run checks` passes.

### 2. Weekdays, paths, studio rules and slugs

Files: `lib/studio/weekdays.ts` (new), `lib/admin/paths.ts` (new), `lib/admin/studio-rules.ts` (new),
`lib/admin/slug.ts` (new)

All pure (no Prisma runtime import: `import type { Weekday } from "@/lib/prisma"` only), so client components can use
them.

`lib/studio/weekdays.ts`:

```ts
import type { Weekday } from "@/lib/prisma";
import { parseWallClockTime } from "@/lib/dates/london-time";

/** The studio's week, Monday first: the order of the schedule list and the day choice. A tuple, so z.enum takes it. */
export const WEEKDAYS = ["MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY", "SUNDAY"] as const satisfies readonly Weekday[];

export const WEEKDAY_LABELS: Record<Weekday, string> = { MONDAY: "Monday", ... SUNDAY: "Sunday" };
export const WEEKDAY_SHORT: Record<Weekday, string> = { MONDAY: "mon", ... SUNDAY: "sun" }; // slug prefixes

export function isWeekday(value: unknown): value is Weekday // WEEKDAYS.some((day) => day === value), no cast

/** Minutes after midnight of a "HH:MM" wall-clock time. */
export function minutesOfDay(time: string): number // via parseWallClockTime

/** Slots in schedule order: Monday first, then by start time ("HH:MM" sorts as text). */
export function compareSlots(a: { weekday: Weekday; startTime: string }, b: { weekday: Weekday; startTime: string }): number
```

`lib/admin/paths.ts`:

```ts
export const ADMIN_PATH = "/admin";
export const ADMIN_CLASSES_PATH = "/admin/classes";
export const ADMIN_SCHEDULE_HREF = `${ADMIN_CLASSES_PATH}?tab=schedule`;
export function adminSessionPath(sessionId: string): string // `/admin/sessions/${encodeURIComponent(sessionId)}`
/** Every page a studio write changes: the admin pages and the public pages that show classes and sessions. */
export const STUDIO_PATHS = [ADMIN_PATH, ADMIN_CLASSES_PATH, "/", "/classes", "/timetable"] as const;
```

`lib/admin/studio-rules.ts`: the limits and every user-facing string, in one place (as `lib/dogs/dog-rules.ts`).

```ts
export const MAX_LIVE_CLASS_TYPES = 12;
export const MAX_LIVE_SLOTS = 40;
export const CLASS_NAME_MAX = 60;
export const CLASS_TEXT_MAX = 600; // description, who-for, owner note
export const DURATION_MIN = 10;
export const DURATION_MAX = 180;
export const DURATION_STEP = 5;
export const CAPACITY_MIN = 1;
export const CAPACITY_MAX = 30;
export const EARLIEST_START = "06:00";
export const LATEST_START = "21:00";
/** A session must end by 23:59 London time, so no session crosses midnight. */
export const LAST_END_MINUTES = 23 * 60 + 59;

// A new class type has no photo (image upload is out of scope). One constant, so the image is easy to swap.
export const NEW_CLASS_IMAGE = { imagePath: "/images/classes/senior-dog-gentle-stretch.webp", imageAlt: "A dog stretching on a yoga mat" };

export const STUDIO_FORM_INVALID_MESSAGE = "Fix the problems with this form.";
export const STUDIO_SAVE_FAILED_MESSAGE = "We could not save this change. Nothing was changed. Try again.";
export const CLASS_TYPE_CAP_MESSAGE = `You can have up to ${MAX_LIVE_CLASS_TYPES} class types. Remove one to add another.`;
export const SLOT_CAP_MESSAGE = `The weekly schedule can hold up to ${MAX_LIVE_SLOTS} sessions. Remove one to add another.`;
export const CLASS_TYPE_GONE_MESSAGE = "This class type is no longer in the studio.";
export const SLOT_GONE_MESSAGE = "This session is no longer in the weekly schedule.";
export const CLASS_TYPE_IN_USE_MESSAGE = "This class is still in the weekly schedule. Remove or change its sessions there first.";
export const SLOT_PAST_MIDNIGHT_MESSAGE = "This class would end after midnight. Pick an earlier start time.";
export const CLASS_TYPE_ADDED_MESSAGE = "Class type added.";
export const CLASS_TYPE_SAVED_MESSAGE = "Class type saved.";
export const ATTENDANCE_NOT_OPEN_MESSAGE = "Attendance opens when the session starts.";
export const ATTENDANCE_GONE_MESSAGE = "This dog is no longer booked into this session.";
export const ATTENDANCE_SAVE_FAILED_MESSAGE = "We could not save attendance. Try again.";

export function endsByMidnight(startTime: string, durationMinutes: number): boolean // minutesOfDay + duration <= LAST_END_MINUTES
export function duplicateClassNameMessage(name: string): string // `There is already a class type called ${name}.`
/** "Fri 25 Dec, 18:00 has 5 dogs booked; capacity can't go below 5." ("1 dog" when 1). */
export function capacityBelowBookedMessage(startsAt: Date, booked: number): string
// uses shortDateLabel(londonDateOf(startsAt)) from lib/studio/timetable and formatLondonTime from lib/dates/london-time
export function durationPastMidnightMessage(weekday: Weekday, startTime: string): string
// `The ${WEEKDAY_LABELS[weekday]} ${startTime} session would end after midnight with this duration.`
export function instructorClashMessage(instructorName: string, weekday: Weekday, startTime: string): string
// `${instructorName} already teaches on ${WEEKDAY_LABELS[weekday]} at ${startTime}.`
export function classTypeRemovedMessage(name: string): string // `${name} has been removed.`
export function slotAddedMessage(created: number): string
// "Added to the schedule. 4 sessions created." ("1 session created", "0 sessions created")
export function slotSavedMessage(updated: number, kept: number): string
// "Saved. 3 upcoming sessions updated." plus, only when kept > 0, " 1 booked session kept its old time." /
// " 2 booked sessions kept their old time."
export function slotRemovedMessage(kept: number): string
// "Removed from the schedule." plus, only when kept > 0, " 1 booked session kept." / " 2 booked sessions kept."
```

`lib/admin/slug.ts`:

```ts
/** A URL-style slug of `text`: lower case, accents dropped, runs of anything else become "-", at most 50 characters. */
export function slugify(text: string, fallback: string): string
// text.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 50)
// then trim a trailing "-" left by the slice; empty result -> fallback
/** `base`, or `base-2`, `base-3`, ... : the first not in `taken`. */
export function uniqueSlug(base: string, taken: ReadonlySet<string>): string
```

Done when: `npm run checks` passes.

### 3. Past-week seed at demo creation

Files: `lib/studio/template.ts` (change), `lib/studio/generate-sessions.ts` (change), `lib/studio/clone-template.ts`
(change), `lib/demo/create-demo-session.ts` (change)

`lib/studio/template.ts`:

- Add to `StudioTemplate`: `pastWeekAbsences: readonly TemplateAbsence[];` with
  `export type TemplateAbsence = { slotSlug: string; ownerName: string };` and the comment "Regulars marked absent in
  the past-week seed; every other past-week dog is marked present."
- Add to `STUDIO_TEMPLATE` (each regular is one the fill plan books into that slot):

  ```ts
  pastWeekAbsences: [
  	{ slotSlug: "mon-puppy", ownerName: "Sofia Reyes" },
  	{ slotSlug: "tue-senior", ownerName: "Eli Moss" },
  	{ slotSlug: "wed-anxious", ownerName: "Hana Ito" },
  	{ slotSlug: "fri-doga", ownerName: "Greta Holm" },
  ],
  ```

`lib/studio/generate-sessions.ts`: add

```ts
/** How far back demo creation seeds sessions, in days. */
export const PAST_WEEK_DAYS = 7;

/**
 * Each slot's one occurrence in the PAST_WEEK_DAYS before `now`: started at or before `now`, and after the same London
 * wall-clock moment PAST_WEEK_DAYS days earlier. The mirror of generateOccurrences: day -7 counts only when today's
 * occurrence hasn't started, so every slot has exactly one. Sorted by start time, then slot order.
 */
export function generatePastWeekOccurrences<S extends SlotForGeneration>(slots: readonly S[], now: Date): Occurrence<S>[] {
	const today = londonDateOf(now);
	const occurrences: Occurrence<S>[] = [];
	for (let offset = -PAST_WEEK_DAYS; offset <= 0; offset++) {
		const date = addCalendarDays(today, offset);
		const weekday = dayOfWeek(date);
		for (const slot of slots) {
			if (WEEKDAY_NUMBER[slot.weekday] !== weekday) continue;
			const startsAt = londonWallClockToUtc(date, slot.startTime);
			// Not started yet: only possible today. Its past-week occurrence is the one on day -7.
			if (startsAt.getTime() > now.getTime()) continue;
			if (offset === -PAST_WEEK_DAYS && londonWallClockToUtc(today, slot.startTime).getTime() <= now.getTime()) continue;
			occurrences.push({ slot, startsAt, endsAt: new Date(startsAt.getTime() + slot.durationMinutes * MINUTE_MS) });
		}
	}
	return occurrences.sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime());
}

/**
 * A slot's occurrences in the demo's own window (the 28 days from `windowStart`, the demo's creation) that start after
 * `now`. Admin edits use it, so a new or moved slot fills the same window demo creation did.
 */
export function upcomingOccurrences<S extends SlotForGeneration>(slot: S, windowStart: Date, now: Date): Occurrence<S>[] {
	return generateOccurrences([slot], windowStart).filter((o) => o.startsAt.getTime() > now.getTime());
}
```

`lib/studio/clone-template.ts`:

- In `cloneStudioTemplate`, build the sessions from
  `[...generatePastWeekOccurrences(slots, now), ...generateOccurrences(slots, now)]` (same mapping as today). Update the
  doc comment: "every session from 7 days before `now` to 28 days ahead".
- `createRegularsAndBookings` needs no change: it already fills every session of the demo, past ones included.
- Add, after it:

  ```ts
  type AttendanceDb = Pick<typeof prisma, "bookingDog">;

  /**
   * Marks the past-week seed's attendance: every dog in a session that has started is present, except the template's
   * fixed absences. Runs in createDemoSession's transaction, after createRegularsAndBookings. Throws when an absence
   * doesn't match exactly one booked dog, so a broken template fails demo creation loudly.
   */
  export async function markPastWeekAttendance(db: AttendanceDb, demoSessionId: string, now: Date): Promise<void> {
  	await db.bookingDog.updateMany({
  		where: { demoSessionId, classSession: { startsAt: { lte: now } } },
  		data: { attendance: "PRESENT", attendanceMarkedAt: now },
  	});
  	for (const absence of STUDIO_TEMPLATE.pastWeekAbsences) {
  		const { count } = await db.bookingDog.updateMany({
  			where: {
  				demoSessionId,
  				dog: { ownerName: absence.ownerName },
  				classSession: { startsAt: { lte: now }, weeklySlot: { slug: absence.slotSlug } },
  			},
  			data: { attendance: "ABSENT", attendanceMarkedAt: now },
  		});
  		if (count !== 1) throw new Error(`Past-week absence ${absence.slotSlug}/${absence.ownerName} matched ${count} booked dogs`);
  	}
  }
  ```

`lib/demo/create-demo-session.ts`: after `await createRegularsAndBookings(tx, demoSession.id, now);` add
`await markPastWeekAttendance(tx, demoSession.id, now);` with the comment "The past week's attendance, so the admin's
session pages show marks straight away." Update the function's doc comment to mention the past week.

Done when: `npm run checks` passes and a demo created in dev (`/sign-in`, Create a demo) has 75 sessions, 15 of them
starting before its `createdAt`, and every `BookingDog` of those 15 has `attendance` set (4 `ABSENT`).

### 4. Public reads list live class types only

Files: `lib/dal/studio.ts` (change), `app/classes/page.tsx` (change)

- `listClassTypes`: add `archivedAt: null` to the signed-in `where`. Comment: "Archived class types leave the lists;
  their kept sessions still show (listUpcomingSessions doesn't filter on it)."
- `listUpcomingSessions`: no change (sessions of archived slots and types keep showing).
- `app/classes/page.tsx`: render the "For" row only when `c.whoFor` is not empty
  (`{c.whoFor ? (<div className="flex gap-4">...</div>) : null}`), since who-for is optional for admin-added classes
  (stored as `""`). `ownerLabel` already trims an empty owner note.

Done when: `npm run checks` passes and `/classes` looks unchanged for a fresh demo.

### 5. Admin reads (DAL)

Files: `lib/dal/admin.ts` (new)

`import "server-only"`. A scope helper like `ownerScope` in `lib/dal/bookings.ts`:

```ts
// Pages gate with requireAdminPage first, so a missing admin here is a bug: fail closed by throwing.
async function adminScope(): Promise<string> {
	const session = await requireAdmin();
	if (isDalError(session)) throw new Error("Admin reads need a signed-in admin");
	return session.user.demoSessionId;
}
```

Functions (every `where` has `demoSessionId` from the scope, never from input):

```ts
export type AdminWeekSession = { id: string; startsAt: Date; endsAt: Date; capacity: number; className: string; bookedDogs: number };
/** Every session (any slot, archived or not) starting in [from, to), in time order. */
export async function listAdminWeekSessions(from: Date, to: Date): Promise<AdminWeekSession[]>
// classSession.findMany where startsAt { gte: from, lt: to }, orderBy [{ startsAt: "asc" }, { id: "asc" }],
// select id, startsAt, endsAt, capacity, classType { name }, _count { bookingDogs }

/** The first and last session start in the demo, or null when it has none. */
export async function getAdminSessionRange(): Promise<{ first: Date; last: Date } | null>
// classSession.aggregate({ where: { demoSessionId }, _min: { startsAt: true }, _max: { startsAt: true } })

export type AdminAttendee = { id: string; ownerName: string; dogName: string; breed: string; notes: string | null; attendance: Attendance | null };
export type AdminSessionDetail = {
	id: string; startsAt: Date; endsAt: Date; capacity: number; className: string; instructorName: string; attendees: AdminAttendee[];
};
/** A session of the admin's demo with its booked dogs, or null (a made-up id and another demo's look the same). */
export const findAdminSession = cache(async (id: string): Promise<AdminSessionDetail | null> => { ... });
// isRecordId(id) first (lib/bookings/booking-rules), else null. classSession.findFirst({ where: { id, demoSessionId }, select:
// ..., bookingDogs: { orderBy: [{ booking: { createdAt: "asc" } }, { dog: { name: "asc" } }, { id: "asc" }],
//   select: { id, attendance, dog: { select: { name, breed, notes, ownerName, ownerUser: { select: { name } } } } } } })
// attendee.id is the BookingDog id; ownerName = dog.ownerUser?.name ?? dog.ownerName ?? "". Removed dogs stay listed.

export type AdminClassType = {
	id: string; name: string; blurb: string; whoFor: string; ownerNote: string; durationMinutes: number; capacity: number; ownerAttends: boolean;
};
/** Live class types in display order. */
export async function listAdminClassTypes(): Promise<AdminClassType[]>   // archivedAt: null, orderBy position asc, id asc

export type AdminSlot = {
	id: string; weekday: Weekday; startTime: string; classType: { id: string; name: string }; instructor: { id: string; name: string };
};
/** Live weekly slots, Monday first, then by start time. */
export async function listAdminSlots(): Promise<AdminSlot[]>   // archivedAt: null, then .sort(compareSlots)

/** The demo's instructors (the template's four), for the slot form. */
export async function listAdminInstructors(): Promise<{ id: string; name: string }[]>   // orderBy position
```

`cache` is React's `cache`, so `generateMetadata` and the session page share one read.

Done when: `npm run checks` passes.

### 6. Form schemas

Files: `lib/admin/class-type-form.ts` (new), `lib/admin/slot-form.ts` (new)

Pattern: `lib/dogs/dog-form.ts` (each field trimmed, aborting at its first failure so there is one message per field).

`lib/admin/class-type-form.ts`:

```ts
const NAME_REQUIRED = "Enter a name.";
const NAME_TOO_LONG = `Use ${CLASS_NAME_MAX} characters or fewer.`;
const NAME_HAS_CONTROL = "The name can't contain line breaks or hidden characters.";
const DESCRIPTION_REQUIRED = "Enter a description.";
const TEXT_TOO_LONG = `Use ${CLASS_TEXT_MAX} characters or fewer.`;
const TEXT_HAS_CONTROL = "Remove hidden characters from this text.";
const DURATION_RANGE = `Enter minutes from ${DURATION_MIN} to ${DURATION_MAX}, in steps of ${DURATION_STEP}.`;
const CAPACITY_RANGE = `Enter a capacity from ${CAPACITY_MIN} to ${CAPACITY_MAX}.`;

// Line breaks are normalised to \n before measuring (browsers send \r\n). \n is the only control character allowed
// in the multi-line fields; the name allows none (as in contact-form).
const multiLine = (required: string | null) => z.string({ error: required ?? TEXT_TOO_LONG })
	.overwrite((t) => t.replace(/\r\n?/g, "\n")).trim()
	// required: .min(1, { error: required, abort: true }) only when required is given
	.max(CLASS_TEXT_MAX, { error: TEXT_TOO_LONG, abort: true })
	.regex(/^(?:\n|[^\p{Cc}])*$/u, { error: TEXT_HAS_CONTROL });
// Build it as two small functions (requiredText, optionalText) rather than a conditional chain, so the types stay simple.

const wholeNumber = (message: string) => z.string({ error: message }).trim()
	.regex(/^\d{1,3}$/, { error: message, abort: true }).transform(Number);

export const classTypeFormSchema = z.object({
	name: z.string({ error: NAME_REQUIRED }).trim().min(1, { error: NAME_REQUIRED, abort: true })
		.max(CLASS_NAME_MAX, { error: NAME_TOO_LONG, abort: true }).regex(/^[^\p{Cc}]*$/u, { error: NAME_HAS_CONTROL }),
	blurb: requiredText(DESCRIPTION_REQUIRED),
	whoFor: optionalText(),
	ownerNote: optionalText(),
	durationMinutes: wholeNumber(DURATION_RANGE).pipe(
		z.number().min(DURATION_MIN, { error: DURATION_RANGE }).max(DURATION_MAX, { error: DURATION_RANGE }).multipleOf(DURATION_STEP, { error: DURATION_RANGE })),
	capacity: wholeNumber(CAPACITY_RANGE).pipe(z.number().min(CAPACITY_MIN, { error: CAPACITY_RANGE }).max(CAPACITY_MAX, { error: CAPACITY_RANGE })),
	ownerAttends: z.boolean(),
});

export type ClassTypeFormResponse = ActionFormResponse<typeof classTypeFormSchema.shape>;
export type ClassTypeFormFields = FormFields<typeof classTypeFormSchema.shape>;

/** The form's raw values. The optional texts are empty when missing; the checkbox is on only when sent as "on". */
export function readClassTypeFormData(formData: FormData) {
	return {
		name: formData.get("name"),
		blurb: formData.get("blurb"),
		whoFor: formData.get("whoFor") ?? "",
		ownerNote: formData.get("ownerNote") ?? "",
		durationMinutes: formData.get("durationMinutes"),
		capacity: formData.get("capacity"),
		ownerAttends: formData.get("ownerAttends") === "on",
	};
}
```

`lib/admin/slot-form.ts`:

```ts
const DAY_INVALID = "Pick a day.";
const TIME_INVALID = `Enter a start time between ${EARLIEST_START} and ${LATEST_START}.`;
const CLASS_INVALID = "Pick a class.";
const INSTRUCTOR_INVALID = "Pick an instructor.";

export const slotFormSchema = z.object({
	weekday: z.enum(WEEKDAYS, { error: DAY_INVALID }),
	startTime: z.string({ error: TIME_INVALID }).trim()
		.regex(/^([01]\d|2[0-3]):[0-5]\d$/, { error: TIME_INVALID, abort: true })
		.refine((t) => t >= EARLIEST_START && t <= LATEST_START, { error: TIME_INVALID }),
	classTypeId: z.string({ error: CLASS_INVALID }).trim().refine(isRecordId, { error: CLASS_INVALID }),
	instructorId: z.string({ error: INSTRUCTOR_INVALID }).trim().refine(isRecordId, { error: INSTRUCTOR_INVALID }),
});
export const SLOT_CLASS_INVALID_MESSAGE = CLASS_INVALID;          // for the action's "not a live class" answer
export const SLOT_INSTRUCTOR_INVALID_MESSAGE = INSTRUCTOR_INVALID;
export type SlotFormResponse = ActionFormResponse<typeof slotFormSchema.shape>;
export type SlotFormFields = FormFields<typeof slotFormSchema.shape>;
export function readSlotFormData(formData: FormData) // weekday, startTime, classTypeId, instructorId via formData.get
```

`ActionFormResponse` and `FormFields` are types from `@kithamm/action-response`.

Done when: `npm run checks` passes.

### 7. Studio locks and class type actions

Files: `lib/admin/studio-locks.ts` (new), `app/actions/studio/class-types.ts` (new)

`lib/admin/studio-locks.ts` (`import "server-only"`):

```ts
type LockDb = Pick<typeof prisma, "$executeRaw" | "$queryRaw">;

/**
 * Serialises one demo's studio writes (class types, slots), so the caps, the unique live name and the instructor clash
 * are checked and written with no other studio write in between (standards §5). Bookings don't take it: they lock
 * session rows, which edits lock next, always in this order (studio, then sessions by id), so the two can't deadlock.
 */
export async function lockStudio(db: LockDb, demoSessionId: string): Promise<void> {
	await db.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`studio:${demoSessionId}`}))`;
}

/** Locks a slot's upcoming sessions as bookSession does (FOR UPDATE), so a booking can't land between count and write. */
export async function lockUpcomingSlotSessions(db: LockDb, demoSessionId: string, weeklySlotId: string, now: Date): Promise<void> {
	await db.$queryRaw`SELECT 1 FROM "ClassSession" WHERE "demoSessionId" = ${demoSessionId} AND "weeklySlotId" = ${weeklySlotId} AND "startsAt" > ${now} ORDER BY id FOR UPDATE`;
}

/** The same for every upcoming session of a class type. */
export async function lockUpcomingClassSessions(db: LockDb, demoSessionId: string, classTypeId: string, now: Date): Promise<void>
// same query with "classTypeId"

/** Revalidates every page a studio write changes. */
export function revalidateStudio(): void { for (const path of STUDIO_PATHS) revalidatePath(path); }
```

After locking, read the sessions with Prisma (never trust the raw rows):
`tx.classSession.findMany({ where: { demoSessionId, <weeklySlotId|classTypeId>, startsAt: { gt: now } }, orderBy: [{ startsAt: "asc" }, { id: "asc" }], select: { id: true, startsAt: true, _count: { select: { bookingDogs: true } } } })`.
Use the same `now` for the lock and the read. Booked means `_count.bookingDogs > 0`.

`app/actions/studio/class-types.ts` (`"use server"`, `const log = createLogger("classTypeActions")`, ids only in logs,
never names or text). Shape of each action, in the order of standards §6:

```ts
export async function createClassType(_prev: ClassTypeFormResponse | undefined, formData: FormData): Promise<ClassTypeFormResponse>
export async function updateClassType(classTypeId: string, _prev: ClassTypeFormResponse | undefined, formData: FormData): Promise<ClassTypeFormResponse>
export async function removeClassType(classTypeId: string): Promise<ActionResponse>
```

Each: `requireAdmin()` first, return the DAL error as is. Ids from the client: `isRecordId` or answer
`err(CLASS_TYPE_GONE_MESSAGE, "NOT_FOUND")`. Parse with `classTypeFormSchema.safeParse(readClassTypeFormData(formData))`;
on failure `errForm(STUDIO_FORM_INVALID_MESSAGE, parsed.error, "VALIDATION")`. Field-level refusals found in the
transaction are returned as `{ ok: false, message: STUDIO_FORM_INVALID_MESSAGE, fields: { <field>: message }, code: "CONFLICT" }`
(a `FormResponseError`, typed as `ClassTypeFormResponse`, no cast). Each transaction returns a discriminated outcome
(as `BookOutcome` in `app/actions/bookings.ts`); logging, revalidating and the response happen after it. Any thrown
error: `log.error(..., { userId, classTypeId }, toError(error))` and `err(STUDIO_SAVE_FAILED_MESSAGE, "SERVER")`.
Success: `log.info`, `revalidateStudio()`, `ok(<message>)`.

**createClassType** transaction:

1. `lockStudio(tx, demoSessionId)`.
2. `tx.classType.count({ where: { demoSessionId, archivedAt: null } }) >= MAX_LIVE_CLASS_TYPES` → outcome `cap` →
   `err(CLASS_TYPE_CAP_MESSAGE, "CONFLICT")`.
3. Live name taken: `tx.classType.findFirst({ where: { demoSessionId, archivedAt: null, name: { equals: data.name, mode: "insensitive" } }, select: { id: true } })`
   → `fields: { name: duplicateClassNameMessage(data.name) }`. This also catches a double submit.
4. Slug: all of the demo's slugs (`tx.classType.findMany({ where: { demoSessionId }, select: { slug: true, position: true } })`,
   archived included, since `(demoSessionId, slug)` is unique), `uniqueSlug(slugify(data.name, "class"), taken)`.
   Position: highest `position` + 1 (0 when there are none).
5. `tx.classType.create({ data: { ...data, ...NEW_CLASS_IMAGE, slug, position, demoSessionId } })`.
6. `ok(CLASS_TYPE_ADDED_MESSAGE)`.

**updateClassType** transaction (`now = new Date()` before it):

1. `lockStudio`. Find the live type: `findFirst({ where: { id, demoSessionId, archivedAt: null } })` (select its
   `durationMinutes`); missing → `err(CLASS_TYPE_GONE_MESSAGE, "NOT_FOUND")`.
2. Name taken by another live type (as above plus `id: { not: classTypeId }`) → `fields.name`.
3. Duration and midnight: for each live slot of this type (`weeklySlot.findMany({ where: { demoSessionId, classTypeId, archivedAt: null } })`),
   `endsByMidnight(slot.startTime, data.durationMinutes)` must hold; the first that fails (in `compareSlots` order) →
   `fields: { durationMinutes: durationPastMidnightMessage(slot.weekday, slot.startTime) }`.
4. `lockUpcomingClassSessions(tx, demoSessionId, classTypeId, now)`, then read them (snippet above).
5. Capacity: among those, the session with the most booked dogs (earliest on a tie); if its count `>` `data.capacity` →
   `fields: { capacity: capacityBelowBookedMessage(session.startsAt, count) }`. Nothing is written.
6. `tx.classType.update({ where: { id: classTypeId }, data })` (name, blurb, whoFor, ownerNote, durationMinutes,
   capacity, ownerAttends).
7. All upcoming sessions (booked or not): `tx.classSession.updateMany({ where: { id: { in: upcomingIds } }, data: { capacity: data.capacity } })`
   (skip when the list is empty).
8. Only when the duration changed, upcoming unbooked sessions get a new end:

   ```ts
   // Prisma's updateMany can't compute from another column. @updatedAt isn't set by raw SQL, so it is set here.
   await tx.$executeRaw`UPDATE "ClassSession" SET "endsAt" = "startsAt" + make_interval(mins => ${data.durationMinutes}), "updatedAt" = NOW() WHERE id = ANY(${unbookedIds})`;
   ```

   Booked and past sessions keep their times.
9. `ok(CLASS_TYPE_SAVED_MESSAGE)`.

**removeClassType** transaction (`now = new Date()` before it):

1. `lockStudio`. Find the live type (select `name`); missing → `NOT_FOUND`.
2. Any live slot uses it (`weeklySlot.count({ where: { demoSessionId, classTypeId, archivedAt: null } }) > 0`) →
   `err(CLASS_TYPE_IN_USE_MESSAGE, "CONFLICT")`.
3. Still referenced by any session or by an archived slot (`classSession.count` or `weeklySlot.count` with
   `classTypeId` > 0) → `update({ data: { archivedAt: now } })`; otherwise `delete`. Comment: deleting a referenced
   row would fail (`NO ACTION`), and archiving keeps the kept sessions' class.
4. `ok(classTypeRemovedMessage(name))`.

Done when: `npm run checks` passes and, called from a quick dev check (or the form in step 12), each rule above
refuses or writes as described.

### 8. Slot actions

Files: `app/actions/studio/slots.ts` (new)

Same shape and conventions as step 7 (`createLogger("slotActions")`).

```ts
export async function createSlot(_prev: SlotFormResponse | undefined, formData: FormData): Promise<SlotFormResponse>
export async function updateSlot(slotId: string, _prev: SlotFormResponse | undefined, formData: FormData): Promise<SlotFormResponse>
export async function removeSlot(slotId: string): Promise<ActionResponse>
```

Shared checks, inside the transaction after `lockStudio`, in this order (each a field refusal as in step 7):

1. Class type live in this demo: `tx.classType.findFirst({ where: { id: data.classTypeId, demoSessionId, archivedAt: null }, select: { id, slug, durationMinutes, capacity } })`
   → else `fields: { classTypeId: SLOT_CLASS_INVALID_MESSAGE }`.
2. Instructor in this demo: `tx.instructor.findFirst({ where: { id: data.instructorId, demoSessionId }, select: { id, name } })`
   → else `fields: { instructorId: SLOT_INSTRUCTOR_INVALID_MESSAGE }`.
3. `endsByMidnight(data.startTime, classType.durationMinutes)` → else `fields: { startTime: SLOT_PAST_MIDNIGHT_MESSAGE }`.
4. Clash: another live slot with the same instructor, weekday and start time
   (`weeklySlot.findFirst({ where: { demoSessionId, archivedAt: null, instructorId, weekday, startTime, id: { not: slotId } } })`,
   no `id` filter on create) → `fields: { startTime: instructorClashMessage(instructor.name, data.weekday, data.startTime) }`.
   This also catches a double submit of the add form.

The window start is the demo's creation:
`const { createdAt } = await tx.demoSession.findUniqueOrThrow({ where: { id: demoSessionId }, select: { createdAt: true } });`

Sessions for a slot are created with
`upcomingOccurrences({ weekday, startTime, durationMinutes: classType.durationMinutes }, createdAt, now)` mapped to
`{ demoSessionId, weeklySlotId, classTypeId, instructorId, startsAt, endsAt, capacity: classType.capacity }` and one
`tx.classSession.createMany`.

**createSlot**: `lockStudio`; live slot count `>= MAX_LIVE_SLOTS` → `err(SLOT_CAP_MESSAGE, "CONFLICT")`; the shared
checks; slug `uniqueSlug(`${WEEKDAY_SHORT[weekday]}-${classType.slug}`, <all the demo's slot slugs>)`;
`tx.weeklySlot.create`; create its sessions; `ok(slotAddedMessage(created))`.

**updateSlot**: `lockStudio`; find the live slot (`findFirst({ where: { id: slotId, demoSessionId, archivedAt: null } })`)
→ else `err(SLOT_GONE_MESSAGE, "NOT_FOUND")`; the shared checks; then

```ts
await lockUpcomingSlotSessions(tx, demoSessionId, slotId, now);
const upcoming = await tx.classSession.findMany({ ...as in step 7, weeklySlotId: slotId });
const booked = upcoming.filter((s) => s._count.bookingDogs > 0);
const unbookedIds = upcoming.filter((s) => s._count.bookingDogs === 0).map((s) => s.id);
// Unbooked sessions have no Booking rows, so nothing references them.
if (unbookedIds.length > 0) await tx.classSession.deleteMany({ where: { id: { in: unbookedIds } } });
await tx.weeklySlot.update({ where: { id: slotId }, data: { weekday, startTime, classTypeId, instructorId } });
// A booked session keeps its snapshot and stays linked to the slot. An occurrence at the same start would break the
// (weeklySlotId, startsAt) unique and duplicate it, so it is skipped.
const keptStarts = new Set(booked.map((s) => s.startsAt.getTime()));
const occurrences = upcomingOccurrences(..., createdAt, now).filter((o) => !keptStarts.has(o.startsAt.getTime()));
```

then create them; `ok(slotSavedMessage(occurrences.length, booked.length))`. Past sessions are never selected
(`startsAt > now`), so they never change.

**removeSlot**: `lockStudio`; find the live slot → else `NOT_FOUND`; lock and read its upcoming sessions; delete the
unbooked ones; if any session of the slot remains (`classSession.count({ where: { weeklySlotId: slotId } }) > 0`, past
or booked) set `archivedAt: now`, else delete the slot; `ok(slotRemovedMessage(booked.length))`.

Done when: `npm run checks` passes.

### 9. Attendance action

Files: `app/actions/attendance.ts` (new)

```ts
"use server";
const log = createLogger("attendanceActions");
const MARKS = ["PRESENT", "ABSENT"] as const;

/**
 * Sets one booked dog's attendance (null clears it). Only for a session of the admin's demo that has started; a
 * made-up id, another demo's or a dog no longer booked is NOT_FOUND. The client reverts its button on any failure.
 */
export async function markAttendance(bookingDogId: string, mark: Attendance | null): Promise<ActionResponse>
```

1. `requireAdmin()`.
2. `isRecordId(bookingDogId)` and `mark === null || MARKS.includes(mark)` (check with a small `isMark(value: unknown)`
   type guard; the value comes from the client) → else `err(ATTENDANCE_GONE_MESSAGE, "NOT_FOUND")` /
   `err(ATTENDANCE_SAVE_FAILED_MESSAGE, "VALIDATION")`.
3. In a `try`: `const row = await prisma.bookingDog.findFirst({ where: { id: bookingDogId, demoSessionId }, select: { classSessionId: true, classSession: { select: { startsAt: true } } } })`.
   Missing → `NOT_FOUND`. `startsAt > now` → `err(ATTENDANCE_NOT_OPEN_MESSAGE, "CONFLICT")`.
4. `prisma.bookingDog.update({ where: { id: bookingDogId }, data: { attendance: mark, attendanceMarkedAt: mark ? now : null } })`.
   A booking can't be cancelled after the start, so the row can't vanish between the read and the write; if it does
   (P2025) answer `NOT_FOUND`.
5. `log.info("Marked attendance", { userId, bookingDogId })`, `revalidatePath(adminSessionPath(row.classSessionId))`,
   `ok("Attendance saved")`.

Done when: `npm run checks` passes.

### 10. UI kit additions

Files: `components/ui/Dialog.tsx` (new), `components/ui/Tabs.tsx` (new), `components/ui/Select.tsx` (change),
`components/ui/DataTable.tsx` (change), `app/globals.css` (change)

`components/ui/Dialog.tsx` (`"use client"`): a controlled native modal for forms, styled exactly as `ConfirmDialog`'s
dialog (same class string, the sheet handle below sm, `max-sm:open:animate-sheet`).

```tsx
type DialogProps = { open: boolean; onClose: () => void; title: string; children: ReactNode };

/**
 * A form in a native modal <dialog>, opened and closed by `open`. Escape, a click on the backdrop and close() all end
 * in onClose, so the owner's state follows the dialog. Below sm it is a bottom sheet. Render the form inside only while
 * open, so each opening starts fresh and closed dialogs hold no duplicate field ids.
 */
export function Dialog({ open, onClose, title, children }: DialogProps) {
	const dialogRef = useRef<HTMLDialogElement>(null);
	const titleId = useId();
	// Syncs the DOM to the prop. No state is set here.
	useEffect(() => {
		const dialog = dialogRef.current;
		if (!dialog) return;
		if (open && !dialog.open) dialog.showModal();
		if (!open && dialog.open) dialog.close();
	}, [open]);
	return (
		<dialog ref={dialogRef} aria-labelledby={titleId} onClose={onClose}
			onClick={(event) => { if (event.target === event.currentTarget) event.currentTarget.close(); }}
			className="<ConfirmDialog's class string>">
			<div aria-hidden="true" className="mx-auto mt-2.5 h-1 w-12 rounded-full bg-border-strong sm:hidden" />
			<div className="grid gap-5 p-6">
				<h2 id={titleId} className="text-2xl">{title}</h2>
				{children}
			</div>
		</dialog>
	);
}
```

The browser returns focus to the opening button when a modal dialog closes; nothing extra is needed.

`components/ui/Tabs.tsx` (`"use client"`): the ARIA tabs pattern, styled as the design's pill tabs.

```tsx
export type TabItem = { id: string; label: string; panel: ReactNode };
type TabsProps = { label: string; items: readonly TabItem[]; initialId: string; /** Search param that holds the tab; the first tab is the default and leaves it out. */ param: string };
```

- `const [active, setActive] = useState(initialId)`; `const baseId = useId()`; tab button refs in a `useRef<(HTMLButtonElement | null)[]>([])`
  set through ref callbacks.
- `select(index, focus)`: `setActive(items[index].id)`; update the address without a navigation:
  `const url = new URL(window.location.href); index === 0 ? url.searchParams.delete(param) : url.searchParams.set(param, items[index].id); window.history.replaceState(null, "", url);`
  then focus the tab when `focus`.
- Tablist: `<div role="tablist" aria-label={label} onKeyDown={...} className="inline-flex max-w-full flex-wrap gap-1 rounded-full border border-border bg-surface-sunken p-1">`.
  ArrowRight / ArrowLeft move to the next / previous tab (wrapping), Home / End to the first / last, each selecting and
  focusing it.
- Each tab: `<button type="button" role="tab" id={`${baseId}-tab-${item.id}`} aria-selected={selected} aria-controls={`${baseId}-panel-${item.id}`} tabIndex={selected ? 0 : -1}`
  with `className="min-h-11 cursor-pointer rounded-full px-4.5 text-sm font-semibold text-ink transition-colors duration-360 ease-calm hover:bg-brand-soft aria-selected:bg-surface-raised aria-selected:text-brand aria-selected:shadow-soft aria-selected:ring-2 aria-selected:ring-brand"`.
- Every panel is rendered (server content stays in the page); inactive ones are `hidden`:
  `<div role="tabpanel" id=... aria-labelledby=... tabIndex={0} hidden={item.id !== active} className="mt-6">`.

`components/ui/Select.tsx`: add `error?: string` like `Field`: `aria-invalid={error ? true : undefined}`,
`aria-describedby={error ? `${id}-error` : undefined}`, add `aria-invalid:border-danger` to the select's classes, and
the same error line under the control as `Field` (`ErrorIcon` and text, id `${id}-error`). Existing callers are
unchanged.

`components/ui/DataTable.tsx`: add `captionHidden?: boolean`; when true the caption's class is `sr-only` (for tables
whose visible heading is an `h2` above them, as the design's admin tables). Update the doc comment.

`app/globals.css`: add after `cell-label`:

```css
/* The admin timetable's booked meter: a native <progress> drawn as the design's thin bar. The fill is currentColor,
   so text-accent marks a full session. */
@utility booked-meter {
	display: block;
	width: 100%;
	height: calc(var(--spacing) * 1.5);
	appearance: none;
	border: 0;
	border-radius: var(--radius-full);
	overflow: hidden;
	background: var(--color-surface-sunken);
	box-shadow: inset 0 0 0 1px var(--color-border);
	color: var(--color-brand);
	&::-webkit-progress-bar {
		background: transparent;
	}
	&::-webkit-progress-value {
		background: currentColor;
	}
	&::-moz-progress-bar {
		background: currentColor;
	}
}
```

Done when: `npm run checks` passes and existing pages using `Select` and `DataTable` render as before.

### 11. Admin shell: layout, header and error boundary

Files: `app/admin/layout.tsx` (change), `app/admin/_components/AdminHeader.tsx` (new), `app/admin/error.tsx` (new)

- `app/admin/layout.tsx`: keep `requireAdminPage("/admin")`; return `<LiveStatusRegion>{children}</LiveStatusRegion>`,
  with the comment from `app/dogs/layout.tsx` adapted (the live region announces the admin flash notices).
- `AdminHeader` (server component), the design's admin page head: sans, bold, smaller than the public `PageHeader`.

  ```tsx
  type AdminHeaderProps = { title: string; lead?: string; children?: ReactNode; /** Replaces the top padding (pt-8). */ topClassName?: string };
  /** An admin page's head: the h1 (with an optional muted line under it) and, beside it, actions or stats. */
  export function AdminHeader({ title, lead, children, topClassName = "pt-8" }: AdminHeaderProps) {
  	return (
  		<header className={`mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-4 px-5 pb-6 ${topClassName}`}>
  			<div className="min-w-0">
  				<h1 className="font-sans text-2xl font-bold tracking-tight">{title}</h1>
  				{lead ? <p className="mt-1 text-ink-muted">{lead}</p> : null}
  			</div>
  			{children}
  		</header>
  	);
  }
  ```

- `app/admin/error.tsx` (`"use client"`), modelled on `app/inbox/error.tsx`: `<AdminHeader title="Studio admin" />`
  then, in `mx-auto w-full max-w-6xl px-5 pb-16`, `<AlertBanner tone="error" title="We could not load this page.">`
  with a secondary small `Button` "Try again" calling `retry()`, and, when `usePathname() !== ADMIN_PATH`, a secondary
  small `ButtonLink` "Back to timetable" to `ADMIN_PATH`. Nothing about the error is shown or logged (same comment as
  the inbox boundary).

Done when: `npm run checks` passes and `/admin` still loads for the admin.

### 12. Classes and schedule page: class types tab

Files: `app/admin/classes/page.tsx` (new), `app/admin/classes/_components/AdminNotice.tsx` (new),
`app/admin/classes/_components/ClassTypesPanel.tsx` (new), `ClassTypeEditor.tsx` (new), `ClassTypeForm.tsx` (new),
`RemoveClassTypeButton.tsx` (new), `app/admin/classes/_components/SchedulePanel.tsx` (new, placeholder this step)

`page.tsx`:

```tsx
export const metadata: Metadata = { title: "Classes and schedule" };

export default async function AdminClassesPage({ searchParams }: PageProps<"/admin/classes">) {
	await requireAdminPage(ADMIN_CLASSES_PATH);
	const [params, classTypes, slots, instructors] = await Promise.all([searchParams, listAdminClassTypes(), listAdminSlots(), listAdminInstructors()]);
	const initialTab = params.tab === "schedule" ? "schedule" : "types";
	return (
		<>
			<AdminHeader title="Classes and schedule" />
			<div className="mx-auto w-full max-w-6xl px-5 pb-16">
				<AdminNoticeProvider>
					<Tabs label="Classes and schedule" param="tab" initialId={initialTab} items={[
						{ id: "types", label: "Class types", panel: <ClassTypesPanel classTypes={classTypes} /> },
						{ id: "schedule", label: "Weekly schedule", panel: <SchedulePanel slots={slots} classTypes={classTypes} instructors={instructors} /> },
					]} />
				</AdminNoticeProvider>
			</div>
		</>
	);
}
```

In this step `SchedulePanel` renders only its `h2` "Weekly schedule"; step 13 fills it.

`AdminNotice.tsx` (`"use client"`): the flash for dialog forms and removals (they return `ok(message)` rather than
redirecting, because a redirect to the same page would keep the open dialog open).

```tsx
type NoticeTone = "success" | "error";
type Notice = { id: number; tone: NoticeTone; message: string; focus: boolean };
type ShowNotice = (tone: NoticeTone, message: string, options?: { focus?: boolean }) => void;
const NoticeContext = createContext<ShowNotice>(() => undefined);

export function AdminNoticeProvider({ children }: { children: ReactNode }) {
	const [notice, setNotice] = useState<Notice | null>(null);
	const bannerRef = useRef<HTMLDivElement>(null);
	const show = useCallback<ShowNotice>((tone, message, options) => {
		setNotice((current) => ({ id: (current?.id ?? 0) + 1, tone, message, focus: options?.focus ?? false }));
	}, []);
	// After a removal the button that had focus is gone, so focus moves to the notice. DOM only, no state.
	useEffect(() => { if (notice?.focus) bannerRef.current?.focus(); }, [notice]);
	return (
		<NoticeContext value={show}>
			{notice ? (
				<div className="mb-6">
					<AlertBanner key={notice.id} ref={bannerRef} focusable tone={notice.tone} title={notice.message} live={false} />
					<LiveStatus text={notice.message} />
				</div>
			) : null}
			{children}
		</NoticeContext>
	);
}
export function useAdminNotice(): ShowNotice { return useContext(NoticeContext); }
```

`ClassTypesPanel.tsx` (server component, props `{ classTypes: AdminClassType[] }`):

- Head row: `<div className="mb-4 flex flex-wrap items-center justify-between gap-4"><h2 className="font-sans text-lg font-bold">Class types</h2><ClassTypeEditor /></div>`
  (no `classType` prop: the add trigger).
- With rows: `DataTable caption="Class types" captionHidden columns={[Name, Duration, Capacity, Owner attends, { label: "Actions", srOnly: true }]}`.
  Each `DataRow`: Name (`<strong>`), Duration `${durationMinutes} min` (`tabular-nums`), Capacity (`tabular-nums`),
  Owner attends `Yes` / `No`, and the actions cell
  `<div className="flex flex-wrap justify-end gap-2 max-md:justify-start"><ClassTypeEditor classType={c} /><RemoveClassTypeButton id={c.id} name={c.name} /></div>`.
- With none: `EmptyState` with `PawIcon` (`size-14 text-brand`) and title "No class types".

`ClassTypeEditor.tsx` (`"use client"`, props `{ classType?: AdminClassType }`):

```tsx
const [open, setOpen] = useState(false);
// A new key per opening, so the form starts from the saved values every time.
const [opening, setOpening] = useState(0);
const trigger = classType
	? <Button variant="secondary" size="sm" aria-haspopup="dialog" onClick={...}>Edit<span className="sr-only"> {classType.name}</span></Button>
	: <Button size="sm" aria-haspopup="dialog" onClick={...}>Add class type<PlusIcon className="size-4" /></Button>;
// onClick: setOpening((n) => n + 1); setOpen(true);
return (
	<>
		{trigger}
		<Dialog open={open} onClose={() => setOpen(false)} title={classType ? "Edit class type" : "New class type"}>
			{open ? <ClassTypeForm key={opening} classType={classType} onDone={() => setOpen(false)} /> : null}
		</Dialog>
	</>
);
```

`ClassTypeForm.tsx` (`"use client"`), modelled on `app/dogs/_components/DogForm.tsx` (controlled values, error summary,
failure alert, focus on failure):

```tsx
export type ClassTypeFormValues = { name: string; blurb: string; whoFor: string; ownerNote: string; durationMinutes: string; capacity: string; ownerAttends: boolean };
type ClassTypeFormProps = { classType?: AdminClassType; onDone: () => void };

const [state, dispatch, pending] = useActionState<ClassTypeFormResponse | undefined, FormData>(async (previous, formData) => {
	const result = classType ? await updateClassType(classType.id, previous, formData) : await createClassType(previous, formData);
	// In the action, not an effect: closing and the flash happen with the result, in the same transition.
	if (result.ok) { showNotice("success", result.message); onDone(); }
	return result;
}, undefined);
```

- Initial values: from `classType` (numbers as strings) or the design's defaults `{ name: "", blurb: "", whoFor: "", ownerNote: "", durationMinutes: "45", capacity: "6", ownerAttends: false }`.
- Errors: `fields` from a failed state → `ErrorSummary` entries for `class-name`, `class-blurb`, `class-who-for`,
  `class-owner-note`, `class-duration`, `class-capacity`; a failure with no field errors (cap, gone, server, expired)
  → `AlertBanner tone="error" focusable` with its message. `useEffect` focuses the summary or alert when `state` is a
  failure (as `DogForm`).
- Fields, `<form action={dispatch} noValidate className="grid gap-5">`:
  `Field` Name (`id="class-name" name="name" required autoComplete="off"`); `TextArea` Description (`class-blurb`,
  `name="blurb"`, required); `TextArea` Who it's for (`class-who-for`, `name="whoFor"`, `optional`); `TextArea` Owner
  note (`class-owner-note`, `name="ownerNote"`, `optional`, hint "Shown on the Classes page when the owner doesn't
  join in."); a `grid gap-5 sm:grid-cols-2` row with `Field` Duration (minutes) (`class-duration`,
  `name="durationMinutes"`, `inputMode="numeric"`, required) and `Field` Capacity (`class-capacity`, `name="capacity"`,
  `inputMode="numeric"`, required); the checkbox
  `<label className="flex min-h-11 cursor-pointer items-center gap-3 font-medium"><input id="class-owner-attends" type="checkbox" name="ownerAttends" checked={values.ownerAttends} onChange={...} className="size-5 cursor-pointer accent-brand" />Owner attends (Doga style)</label>`.
- `const showNotice = useAdminNotice();` at the top of the component.
- Actions row `flex flex-wrap items-center gap-3`: submit `Button` (`pending={pending}`, `disabled={pending}`) labelled
  "Save" / "Saving…" when editing and "Add class type" / "Adding…" when adding; `Button variant="quiet"` "Cancel"
  calling `onDone`.

`RemoveClassTypeButton.tsx` (`"use client"`, props `{ id: string; name: string }`):

```tsx
const showNotice = useAdminNotice();
const [pending, startTransition] = useTransition();
<ConfirmDialog triggerLabel={pending ? "Removing…" : "Remove"} triggerVariant="danger-quiet" triggerSize="sm" triggerContext={name}
	triggerPending={pending} title={`Remove ${name}?`} confirmLabel="Remove class type" cancelLabel="Keep class type"
	onConfirm={() => startTransition(async () => {
		const result = await removeClassType(id);
		showNotice(result.ok ? "success" : "error", result.message, { focus: true });
	})}>
	It will no longer be offered or listed. Sessions already on the timetable stay.
</ConfirmDialog>
```

Done when: `npm run checks` passes; as the admin, `/admin/classes` shows the four class types; Add creates one that
appears in the list and on `/classes` (as the owner), with a success notice; Edit saves with a notice; a blank name
shows the summary and the inline error and saves nothing; a capacity below a booked session's dogs shows the
"... capacity can't go below N." error on Capacity; Remove on a class with live slots shows the in-use error; Escape
and Cancel close the dialog.

### 13. Classes and schedule page: weekly schedule tab

Files: `app/admin/classes/_components/SchedulePanel.tsx` (change), `SlotEditor.tsx` (new), `SlotForm.tsx` (new),
`RemoveSlotButton.tsx` (new)

`SchedulePanel` (server component, props `{ slots: AdminSlot[]; classTypes: AdminClassType[]; instructors: { id: string; name: string }[] }`):

- Head row as in step 12 with `h2` "Weekly schedule" and `<SlotEditor classTypes={...} instructors={...} />` (the add
  trigger: "Add session" with `PlusIcon`). Pass only `{ id, name }` of each class type to the client.
- With rows: `DataTable caption="Weekly schedule" captionHidden` with columns Day, Time, Class, Instructor, Actions
  (srOnly). Cells: `WEEKDAY_LABELS[slot.weekday]`, `slot.startTime` (`tabular-nums`), class name, instructor name, and
  actions `<SlotEditor slot={slot} .../>` (Edit, sr-only context `${WEEKDAY_LABELS[weekday]} ${startTime}`) and
  `<RemoveSlotButton id={slot.id} label={`${WEEKDAY_LABELS[weekday]} ${startTime} ${slot.classType.name}`} />`.
- With none: `EmptyState` with `CalendarIcon`, title "No sessions scheduled", body "Add a session to start the week."

`SlotEditor.tsx`: the same structure as `ClassTypeEditor`; dialog title "Add to weekly schedule" (add) / "Edit session"
(edit).

`SlotForm.tsx`: the same structure as `ClassTypeForm`, calling `createSlot` / `updateSlot(slot.id, ...)`.

- Values `{ weekday: Weekday; startTime: string; classTypeId: string; instructorId: string }`; add defaults
  `{ weekday: "MONDAY", startTime: "09:30", classTypeId: classTypes[0]?.id ?? "", instructorId: instructors[0]?.id ?? "" }`.
- Fields in two `grid gap-5 sm:grid-cols-2` rows: `Select` Day (`slot-day`, `name="weekday"`, options from `WEEKDAYS`
  with `WEEKDAY_LABELS`), `Field` Start time (`slot-time`, `name="startTime"`, `type="time"`, `min={EARLIEST_START}`,
  `max={LATEST_START}`, `step={300}`, required); `Select` Class (`slot-class`, `name="classTypeId"`), `Select`
  Instructor (`slot-instructor`, `name="instructorId"`). Pass `error={fields?.weekday}` etc. to each.
- Error summary ids: `slot-day`, `slot-time`, `slot-class`, `slot-instructor`.
- Submit "Add to schedule" / "Adding…" (add) or "Save" / "Saving…" (edit), and "Cancel".

`RemoveSlotButton.tsx`: as `RemoveClassTypeButton`, calling `removeSlot(id)`; `triggerContext={label}`,
title `Remove ${label}?`, confirm "Remove session", cancel "Keep session", body "Upcoming sessions nobody has booked
are deleted. Booked and past sessions stay on the timetable."

Differs from the design: Remove sits in the row beside Edit (the design puts the slot's Remove inside its edit
dialog), so class types and slots remove the same way and no dialog opens over another. (Superseded by step 18: Kit
asked in review for the design's placement, so the slot's Remove moves into its edit dialog.)

Done when: `npm run checks` passes; as the admin, adding a slot for a new class type shows "Added to the schedule. N
sessions created." and its sessions appear on `/timetable` as the owner; moving a slot with one booked session shows
"Saved. N upcoming sessions updated. 1 booked session kept its old time." and the owner's booking keeps its time;
removing a slot with a booked session removes it from the list and keeps the booked session; a clash names the
instructor; `/admin/classes?tab=schedule` opens on the schedule tab and the arrow keys move between tabs.

### 14. Session page with attendance

Files: `app/admin/sessions/[id]/page.tsx` (new), `app/admin/sessions/[id]/_components/AttendanceToggle.tsx` (new),
`lib/admin/week.ts` (new, the parts this step needs: `mondayOf`, `adminWeekHref`; step 15 adds the rest)

`lib/admin/week.ts` (pure):

```ts
/** The Monday of `date`'s week (the studio's week runs Monday to Sunday). */
export function mondayOf(date: CalendarDate): CalendarDate { return addCalendarDays(date, -((dayOfWeek(date) + 6) % 7)); }
/** The admin timetable at the week starting `monday`. */
export function adminWeekHref(monday: CalendarDate): string { return `${ADMIN_PATH}?week=${calendarDateKey(monday)}`; }
```

`page.tsx`:

```tsx
export async function generateMetadata({ params }: PageProps<"/admin/sessions/[id]">): Promise<Metadata> {
	const { id } = await params;
	await requireAdminPage(adminSessionPath(id));
	const session = await findAdminSession(id);
	return { title: session ? session.className : "Session" };
}

export default async function AdminSessionPage({ params }: PageProps<"/admin/sessions/[id]">) {
	const { id } = await params;
	await requireAdminPage(adminSessionPath(id));
	// Whether attendance is open depends on the clock, so the page renders per request.
	await connection();
	const now = new Date();
	// A made-up id and another demo's session look the same: a 404.
	const session = await findAdminSession(id);
	if (!session) notFound();
	const started = session.startsAt.getTime() <= now.getTime();
	const present = session.attendees.filter((a) => a.attendance === "PRESENT").length;
	...
}
```

Layout:

- `<nav aria-label="Breadcrumb" className="mx-auto w-full max-w-6xl px-5 pt-8 text-sm">` with a `Link` to
  `adminWeekHref(mondayOf(londonDateOf(session.startsAt)))`, `className="inline-flex min-h-11 items-center gap-1.5"`,
  `BackIcon size-4` and "Timetable" (as the inbox message page's back link).
- `<AdminHeader title={session.className} lead={`${longDateLabel(londonDateOf(session.startsAt))}, ${formatLondonTime(session.startsAt)} to ${formatLondonTime(session.endsAt)}. ${session.instructorName}`}>`
  with the stats as children:
  `<dl className="flex flex-wrap gap-x-8 gap-y-2">` and three `<div className="flex flex-col-reverse">` each with
  `<dt className="text-sm text-ink-muted">Capacity</dt><dd className="text-xl font-bold tabular-nums">{capacity}</dd>`
  (Booked: `attendees.length`; Present: `present`). Pass `topClassName="pt-2"`, because the breadcrumb is above it.
- Body `mx-auto w-full max-w-6xl px-5 pb-16`:
  - No attendees: `EmptyState` with `PawIcon`, title "No attendees", body "Nobody has booked this session."
  - Otherwise: when not started, `<p id="attendance-hint" className="mb-4 text-sm text-ink-muted">{ATTENDANCE_NOT_OPEN_MESSAGE}</p>`;
    then `DataTable caption="Attendees" captionHidden` with columns Owner, Dog, Breed, Notes, Attendance. Cells:
    owner name; `<strong>` dog name; breed; notes (`break-words whitespace-pre-line`) or
    `<span className="text-ink-muted">None</span>`; and
    `<AttendanceToggle bookingDogId={a.id} dogName={a.dogName} mark={a.attendance} disabled={!started} />`.

`AttendanceToggle.tsx` (`"use client"`):

```tsx
type Props = { bookingDogId: string; dogName: string; mark: Attendance | null; disabled: boolean };

export function AttendanceToggle({ bookingDogId, dogName, mark, disabled }: Props) {
	// Shows the press at once; when the action ends, the revalidated page's mark replaces it, so a failure reverts.
	const [optimisticMark, setOptimisticMark] = useOptimistic(mark);
	const [failed, setFailed] = useState(false);
	const [, startTransition] = useTransition();
	function choose(choice: Attendance) {
		// Pressing the active choice again clears the mark.
		const next = optimisticMark === choice ? null : choice;
		setFailed(false);
		startTransition(async () => {
			setOptimisticMark(next);
			const result = await markAttendance(bookingDogId, next);
			if (!result.ok) setFailed(true);
		});
	}
	...
}
```

Markup: `<div role="group" aria-label={`Attendance for ${dogName}`} className="inline-flex overflow-hidden rounded-full border-2 border-border-strong">`
with two `<button type="button" aria-pressed={...} disabled={disabled} aria-describedby={disabled ? "attendance-hint" : undefined}>`:
"Present" and "Absent". Button classes:
`min-h-11 min-w-11 cursor-pointer bg-surface-raised px-3.5 text-sm font-semibold text-ink focus-visible:-outline-offset-3 disabled:cursor-not-allowed disabled:bg-surface-sunken disabled:text-ink-muted`
plus `aria-pressed:bg-brand aria-pressed:text-brand-contrast` on Present and
`border-l-2 border-border-strong aria-pressed:bg-ink-muted aria-pressed:text-brand-contrast` on Absent. When `failed`:
`<p role="alert" className="mt-1.5 flex items-start gap-1.5 text-sm font-medium text-danger"><ErrorIcon className="mt-0.5 size-4.5 shrink-0" /><span>{`Attendance for ${dogName} wasn't saved. Try again.`}</span></p>`.

Done when: `npm run checks` passes; as the admin, `/admin/sessions/<a past seeded session id>` shows its regulars
with Present / Absent marked and the counts; pressing a choice updates Present, survives a reload, and pressing it
again clears it; a future session's buttons are disabled with the hint; another demo's id and a made-up id are 404s.

### 15. Admin timetable week view

Files: `lib/admin/week.ts` (change), `app/admin/page.tsx` (change), `app/admin/_components/AdminSessionLink.tsx` (new),
`app/admin/_components/WeekPager.tsx` (new), `components/SignedInLead.tsx` (delete)

Add to `lib/admin/week.ts`:

```ts
export const WEEK_DAYS = 7;
const WEEK_KEY = /^(\d{4})-(\d{2})-(\d{2})$/;

/** A "YYYY-MM-DD" Monday, or null for anything else (a list, a bad date, another weekday). */
export function parseWeekKey(raw: unknown): CalendarDate | null
// string only; regex; build the date; reject when calendarDateKey(addCalendarDays(date, 0)) !== raw (2026-02-31);
// reject when dayOfWeek(date) !== 1

export type AdminWeek = { start: CalendarDate; label: string; previousHref: string | null; nextHref: string | null };

/**
 * The week to show: the requested Monday when it lies between the first and last weeks with sessions (always allowing
 * the current week), otherwise the current week. Previous and Next exist only inside that range.
 */
export function resolveAdminWeek(raw: string | string[] | undefined, now: Date, range: { first: Date; last: Date } | null): AdminWeek
// current = mondayOf(londonDateOf(now)); min/max = the earlier/later (by calendarDateKey) of current and
// mondayOf(londonDateOf(range.first / range.last)); requested = parseWeekKey(raw); start = requested within [min, max] ? requested : current;
// previousHref = key(start) > key(min) ? adminWeekHref(addCalendarDays(start, -7)) : null; nextHref likewise with max.
// label = weekLabel(start)

/** "21 Dec to 27 Dec". */
export function weekLabel(start: CalendarDate): string   // dayMonthLabel from lib/studio/timetable

/** The UTC instants the week runs between: London midnight on its Monday and on the next Monday. */
export function weekBounds(start: CalendarDate): { from: Date; to: Date }
// londonWallClockToUtc(start, "00:00"), londonWallClockToUtc(addCalendarDays(start, 7), "00:00")

export type AdminDay<S> = { key: string; label: string; sessions: S[] };
/** Monday to Sunday of the week from `start`, each with its sessions in input order. "Mon 21 Dec" labels. */
export function buildAdminWeek<S extends { startsAt: Date }>(sessions: readonly S[], start: CalendarDate): AdminDay<S>[]
// group by calendarDateKey(londonDateOf(startsAt)); label = shortDateLabel(date)
```

`app/admin/page.tsx` (replace the current content; `SignedInLead` and the "deleted 24 hours" paragraph go):

```tsx
export const metadata: Metadata = { title: "Timetable" };

export default async function AdminTimetablePage({ searchParams }: PageProps<"/admin">) {
	await requireAdminPage(ADMIN_PATH);
	// The week and "past" depend on the clock, so the page renders per request.
	await connection();
	const now = new Date();
	const [params, range] = await Promise.all([searchParams, getAdminSessionRange()]);
	const week = resolveAdminWeek(params.week, now, range);
	const { from, to } = weekBounds(week.start);
	const days = buildAdminWeek(await listAdminWeekSessions(from, to), week.start);
	const total = days.reduce((count, day) => count + day.sessions.length, 0);
	...
}
```

Layout:

- `<AdminHeader title="Timetable">` with `<div className="flex flex-wrap gap-2">` holding `ButtonLink variant="secondary" size="sm"`
  "Edit weekly schedule" (`ADMIN_SCHEDULE_HREF`) and "Class types" (`ADMIN_CLASSES_PATH`).
- Body `mx-auto w-full max-w-6xl px-5 pb-16`: `<WeekPager week={week} />`, then
  - `total === 0`: `EmptyState` with `CalendarIcon`, title "No sessions this week".
  - Otherwise `<div className="grid gap-4 lg:grid-cols-7 lg:gap-2.5">` (stacked days below lg, seven columns from lg),
    each day `<section aria-labelledby={`admin-day-${day.key}`} className="grid min-w-0 content-start gap-2">` with
    `<h2 id=... className="font-sans text-sm font-bold">{day.label}</h2>` then each session as
    `<AdminSessionLink session={s} past={s.startsAt.getTime() <= now.getTime()} />`, or
    `<p className="text-sm text-ink-muted">None</p>`.

`WeekPager.tsx` (server component): `<nav aria-label="Weeks" className="mb-6 flex flex-wrap items-center justify-between gap-3">`:
a `ButtonLink variant="secondary" size="sm"` "Previous week" (with `BackIcon size-4` before the text) when
`week.previousHref`, otherwise an empty `<span />` keeping the layout; `<p className="font-semibold">{week.label}</p>`;
"Next week" (with `ArrowIcon size-4` after the text) when `week.nextHref`, otherwise `<span />`.

`AdminSessionLink.tsx` (server component, props `{ session: AdminWeekSession; past: boolean }`):

```tsx
const full = session.bookedDogs >= session.capacity;
<Link href={adminSessionPath(session.id)}
	className={`grid min-h-11 gap-1 rounded-sm border border-border px-3 py-2.5 text-sm text-ink no-underline transition-colors hover:bg-brand-soft hover:text-ink ${past ? "bg-surface-sunken" : "bg-surface-raised"}`}>
	<span className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
		<b className="tabular-nums">{formatLondonTime(session.startsAt)}</b> {session.className}
		{past ? <Badge tone="muted">Past</Badge> : null}
	</span>
	<span className="text-ink-muted tabular-nums">{`${session.bookedDogs}/${session.capacity} booked`}</span>
	{/* The text above says the same, so the bar is decorative. */}
	<progress aria-hidden="true" max={session.capacity} value={session.bookedDogs} className={`booked-meter ${full ? "text-accent" : ""}`} />
</Link>
```

Differs from the design: a Monday-to-Sunday week with Previous / Next (not the next 7 days), and past sessions are
sunken with a "Past" badge.

Delete `components/SignedInLead.tsx` (nothing else imports it; check with a search first).

Done when: `npm run checks` passes; as the admin, `/admin` shows this week Monday to Sunday with booked counts and
meters, past sessions marked; Previous goes back to the seeded past week and then disappears; Next goes forward to
the last week with sessions and then disappears; `?week=garbage` and an out-of-range Monday show the current week;
each session links to its session page; the days stack on a 375px phone.

### 16. Admin navigation and docs

Files: `lib/site/navigation.ts` (change), `components/NavLinks.tsx` (change), `docs/data-model.md` (change)

`lib/site/navigation.ts`:

```ts
export const ADMIN_NAV: readonly NavLink[] = [
	{ label: "Timetable", href: "/admin" },
	{ label: "Classes and schedule", href: "/admin/classes" },
	INBOX,
	{ label: "Public site", href: "/" },
];

/**
 * The link that is the current page: the longest href that matches `pathname` (isCurrentPath), so /admin/classes is
 * Classes and schedule, not Timetable as well, while /admin/sessions/... is still Timetable.
 */
export function currentNavHref(pathname: string | null, links: readonly NavLink[]): string | null
```

`footerAccountLinks` is unchanged (its admin entry stays "Studio admin", `/admin`). `isCurrentPath` is unchanged.

`components/NavLinks.tsx`: compute `const currentHref = currentNavHref(pathname, links);` once and use
`link.href === currentHref` for `current`.

`docs/data-model.md`: in "The studio", add `archivedAt` to `ClassType` and `WeeklySlot` and replace "Studio writes
arrive with admin-timetable. Deleting a class type ..." with a short "Admin edits" section covering: writes go through
`app/actions/studio/` under a per-demo advisory lock, then `FOR UPDATE` on the sessions touched; upcoming means
starting after now and booked means at least one `BookingDog`; slot edits delete and regenerate upcoming unbooked
sessions in the demo's original 28-day window (a kept booked session's start is skipped), booked and past ones keep
their snapshot and slot; class type text shows everywhere at once, capacity reaches every upcoming session and is
refused below any one's booked dogs, duration reaches upcoming unbooked ones; removing a slot deletes its upcoming
unbooked sessions and archives it if sessions remain, else deletes it; a class type can be removed only with no live
slot and is archived if anything references it; archived rows are hidden from lists, choices and caps (12 class types,
40 slots); an instructor can't have two live slots at the same day and time. In "Bookings", add
`BookingDog.attendance` and `attendanceMarkedAt` (set only once the session has started). Update the sessions
paragraph: creation also generates each slot's one occurrence in the 7 days before creation, filled to the fill plan,
every dog marked present except `STUDIO_TEMPLATE.pastWeekAbsences`; owner pages and the public timetable show only
upcoming sessions; existing demos aren't backfilled.

Done when: `npm run checks` passes; the admin header and drawer show Timetable, Classes and schedule, Inbox, Public
site, with only the right one marked current on `/admin`, `/admin/classes` and a session page.

### 17. Total-row ceilings for class types and slots

Kit asked in review (feedback.md #1). Archiving keeps rows, so add, book, remove can pile up archived slots and class
types without ever passing the live caps. A generous ceiling on all rows, archived included, bounds them.

Files: `lib/admin/studio-rules.ts` (change), `app/actions/studio/class-types.ts` (change), `app/actions/studio/slots.ts`
(change)

`lib/admin/studio-rules.ts`, after `MAX_LIVE_SLOTS`:

```ts
// Every row a demo holds, archived included. Removing a row that sessions still reference archives it, so the live caps
// alone don't bound a demo's rows; these do. Far above anything a visitor trying the admin would reach.
export const MAX_TOTAL_CLASS_TYPES = MAX_LIVE_CLASS_TYPES * 5;
export const MAX_TOTAL_SLOTS = MAX_LIVE_SLOTS * 5;
```

and after `SLOT_CAP_MESSAGE`:

```ts
// Removing a row doesn't free room under the total ceilings, so these don't say "Remove one".
export const CLASS_TYPE_TOTAL_CAP_MESSAGE = "This demo has reached its limit of new class types. Edit an existing one instead.";
export const SLOT_TOTAL_CAP_MESSAGE = "This demo has reached its limit of new sessions in the weekly schedule. Edit an existing one instead.";
```

`app/actions/studio/class-types.ts`, `createClassType`'s transaction: import `MAX_TOTAL_CLASS_TYPES` and
`CLASS_TYPE_TOTAL_CAP_MESSAGE`; directly after the existing live-cap check (`live >= MAX_LIVE_CLASS_TYPES`), add:

```ts
const total = await tx.classType.count({ where: { demoSessionId } });
if (total >= MAX_TOTAL_CLASS_TYPES) {
	return { ok: false, reason: "total cap", response: err(CLASS_TYPE_TOTAL_CAP_MESSAGE, "CONFLICT") };
}
```

`app/actions/studio/slots.ts`, `createSlot`'s transaction: import `MAX_TOTAL_SLOTS` and `SLOT_TOTAL_CAP_MESSAGE`;
directly after the existing live-cap check (`live >= MAX_LIVE_SLOTS`), add:

```ts
const total = await tx.weeklySlot.count({ where: { demoSessionId } });
if (total >= MAX_TOTAL_SLOTS) return { ok: false, reason: "total cap", response: err(SLOT_TOTAL_CAP_MESSAGE, "CONFLICT") };
```

Both run after `lockStudio`, so concurrent adds can't pass them. The live cap is checked first, so its message wins
when both apply. `updateClassType`, `updateSlot` and the removals are unchanged (they never add a row). The forms
already show a refusal with no field errors as their alert, so no UI change is needed.

Done when: `npm run checks` passes; with a demo's class type rows (archived included) at `MAX_TOTAL_CLASS_TYPES`,
`createClassType` returns `CONFLICT` with `CLASS_TYPE_TOTAL_CAP_MESSAGE` and writes nothing, and likewise
`createSlot` at `MAX_TOTAL_SLOTS`.

### 18. Slot Remove inside the slot dialog

Kit asked in review (feedback.md #3): follow the design, which puts a slot's Remove in its edit dialog's form actions,
pushed to the right, and leaves the schedule rows with Edit only. Remove still asks first through `ConfirmDialog`
(the description's confirmation), which now opens over the form dialog. Class types keep Remove in their rows.

Files: `components/ui/Dialog.tsx` (change), `app/admin/classes/_components/RemoveSlotButton.tsx` (change),
`app/admin/classes/_components/SlotForm.tsx` (change), `app/admin/classes/_components/SchedulePanel.tsx` (change)

`components/ui/Dialog.tsx`: React passes a `close` event up the component tree (unlike the DOM, where it doesn't
bubble), so closing a `ConfirmDialog` rendered inside this dialog would call this dialog's `onClose` and close the form
too. Only the dialog's own close may end it. Replace `onClose={onClose}` with:

```tsx
// React propagates close through the component tree, so a dialog opened inside this one (a ConfirmDialog) would
// otherwise close this one too when it closes. Only this dialog's own close ends it.
onClose={(event) => {
	if (event.target === event.currentTarget) onClose();
}}
```

The backdrop `onClick` already compares `event.target` with `event.currentTarget`, so a click inside the nested
dialog, or on its backdrop, doesn't close the form. Add one sentence to the doc comment: "A ConfirmDialog may open
inside it; closing that one leaves this one open."

`RemoveSlotButton.tsx`: props become `{ id: string; label: string; onDone: () => void }`, where `onDone` closes the
form dialog it sits in. The trigger is the form's size (drop `triggerSize="sm"`) and pushed to the end of the actions
row with `triggerClassName="ms-auto"`; drop `triggerContext` (the dialog's title already says which session). Title,
labels and body are unchanged (`Remove ${label}?`, "Remove session", "Keep session"). `onConfirm`:

```tsx
startRemoving(async () => {
	const result = await removeSlot(id);
	// The form dialog closes first: the page behind a modal is inert, so the notice could not take focus while it is open.
	onDone();
	showNotice(result.ok ? "success" : "error", result.message, { focus: true });
})
```

Update its doc comment to: "Remove a schedule slot from its edit dialog, behind a confirmation. The result closes the
dialog and shows as a notice that takes focus."

`SlotForm.tsx`: import `RemoveSlotButton`. In the actions row (`flex flex-wrap items-center gap-3`), after the Cancel
button, render only when editing:

```tsx
{slot ? (
	<RemoveSlotButton
		id={slot.id}
		label={`${WEEKDAY_LABELS[slot.weekday]} ${slot.startTime} ${slot.classType.name}`}
		onDone={onDone}
	/>
) : null}
```

The label comes from the saved `slot`, not the edited values, so it names the session being removed. The add form
has no Remove. `ConfirmDialog`'s buttons are `type="button"`, so its dialog inside the `<form>` never submits it.

`SchedulePanel.tsx`: remove the `RemoveSlotButton` import and its use in the actions cell, which keeps only
`<SlotEditor slot={slot} classTypes={classChoices} instructors={instructors} />` inside the existing
`flex flex-wrap justify-end gap-2 max-md:justify-start` wrapper. Doc comment: "The Weekly schedule tab: the live slots
as a table (cards on a phone), with Add and Edit. Remove is in each slot's edit dialog."

Focus, in order: confirming closes the `ConfirmDialog` (focus to its trigger, inside the form), `onDone` closes the
form dialog (the browser returns focus to the row's Edit), then the notice's effect moves focus to the notice. On
success the row leaves the list when the page revalidates.

Done when: `npm run checks` passes; as the admin, the schedule rows show only Edit; the Edit dialog shows Save, Cancel
and, at the right, Remove; the Add dialog has no Remove; Remove opens the confirmation over the form, and Keep session
(or Escape) returns to the still-open form; Remove session closes both, shows the removal notice with focus on it,
and the row is gone.

## Behaviour the tests must cover

Access and scope (integration):
- Every admin page (`/admin`, `/admin/classes`, `/admin/sessions/[id]`) redirects signed-out visitors and owners to
  sign-in; every action (`createClassType`, `updateClassType`, `removeClassType`, `createSlot`, `updateSlot`,
  `removeSlot`, `markAttendance`) returns `NOT_AUTHORIZED` / `FORBIDDEN` / `EXPIRED` for no session, an owner and an
  expired demo before any database work.
- Another demo's class type, slot, session or booking-dog id, and a made-up id, is "not found" (pages 404, actions
  `NOT_FOUND`) and changes nothing in either demo. Edits never touch the template or another demo's rows.

Week view (`lib/admin/week.ts` unit; page integration):
- Monday-to-Sunday grouping in London time, across a clock change; labels "Mon 21 Dec"; range label.
- `parseWeekKey` rejects non-Mondays, impossible dates, lists, junk; `resolveAdminWeek` falls back to the current week
  and gives Previous/Next only inside [first session's week, last session's week] (always including the current week);
  no links when there are no sessions.
- Booked counts per session; past (started) sessions marked; "None" on an empty day; empty state for an empty week.

Session page and attendance:
- Details, counts (Capacity, Booked dogs, Present), attendee rows with owner name (login name or regular's name), dog,
  breed, notes or "None"; the "No attendees" empty state.
- `markAttendance` sets PRESENT / ABSENT / null with `attendanceMarkedAt` set or cleared; refuses before the start
  (`CONFLICT`), a dog not booked in that session or another demo's (`NOT_FOUND`), and a bad mark value.
- The toggle shows the press at once, clears on a second press, reverts and shows the inline error when the action
  fails, and is disabled with the hint before the start (unit, with the action mocked).

Class types:
- Validation messages for every field rule (name 1 to 60, control characters, case-insensitive unique among live
  types; description 1 to 600; who-for and owner note optional up to 600; duration 10 to 180 in steps of 5; capacity
  1 to 30; non-numeric and empty numbers); nothing saved on failure.
- Add: slug generated and unique (suffix when taken, including by archived rows), placeholder image and alt, position
  after the last; appears on `/classes`; has no sessions; the 12-live cap (archived rows don't count); a repeated add
  is refused by the unique name.
- Edit: text fields show on sessions at once; capacity applies to every upcoming session, booked or not, and is refused
  as a whole (nothing changes) when below any upcoming session's booked dogs, naming the session with the most;
  duration changes the end of upcoming unbooked sessions only; past sessions never change; a duration that would take
  a live slot past midnight is refused.
- Remove: refused while a live slot uses it; archived when sessions (or an archived slot) reference it, else deleted;
  archived types leave the admin list, `/classes` and the slot form's choices, while their kept sessions still show on
  the public timetable, booking pages and the admin timetable.

Slots:
- Validation: day, "HH:MM" between 06:00 and 21:00, end by 23:59 with the class's duration, live class and instructor
  in this demo.
- Add: creates sessions from now to the demo's 28-day end (none before now, none after the window), with the class's
  capacity and duration; flash count; the 40-live cap; the instructor clash (live only) and a repeated add refused.
- Edit: upcoming unbooked sessions regenerated to the new day/time/class/instructor; booked and past sessions keep
  their details and slot; an occurrence colliding with a kept booked session is skipped; flash counts.
- Remove: upcoming unbooked sessions deleted; archived when booked or past sessions remain (they stay on timetables
  and the owner's bookings), else deleted; flash count of kept booked sessions.
- Races: a booking committed just before an edit counts as booked (its session is kept, capacity check sees it); a
  booking attempted while an edit holds the lock ends as "no longer on the timetable" when its session was deleted.
  Concurrent adds can't pass the caps or create duplicate names or clashes.

Total-row ceilings (step 17, integration):
- `createClassType` is refused (`CONFLICT`, `CLASS_TYPE_TOTAL_CAP_MESSAGE`, nothing written) once the demo's class
  types, archived included, number `MAX_TOTAL_CLASS_TYPES`, even with fewer than `MAX_LIVE_CLASS_TYPES` live; one
  below the ceiling still adds. The same for `createSlot` with `MAX_TOTAL_SLOTS` and `SLOT_TOTAL_CAP_MESSAGE`.
- When the live cap is also reached, the live cap's message is the one returned.
- Edits and removals are not refused by the ceiling.

Slot Remove in the dialog (step 18, unit with the actions mocked):
- Schedule rows have Edit and no Remove; the edit dialog has Remove, the add dialog doesn't.
- Remove asks through the confirmation; Keep session leaves the form dialog open; Remove session calls `removeSlot`
  with the slot's id, closes the form dialog and shows the result as a notice (success or error).
- `Dialog`: a nested dialog closing doesn't call the outer `onClose`; the dialog's own close (Escape, backdrop,
  close()) still does.

Demo creation (past week):
- 15 extra sessions, one per slot, all starting in the 7 days before creation; filled to the fill plan; every dog
  marked PRESENT except the four template absences (ABSENT); still all in the creation transaction (a failure leaves
  nothing). The public timetable and the owner's pages still show only upcoming sessions.

Navigation and public pages:
- Admin nav is Timetable, Classes and schedule, Inbox, Public site; `currentNavHref` picks the longest match.
- `/classes` hides the "For" row for an empty who-for.
- Accessibility (Playwright): `/admin`, `/admin/classes` (both tabs, an open dialog), and a session page pass axe, at
  phone and desktop widths.

Existing tests the test writer changes for this feature (no deletions):
- `__tests__/unit/lib/site/navigation.test.ts` and `__tests__/unit/components/SiteHeader.test.tsx`: the admin links
  are now Timetable, Classes and schedule, Inbox, Public site.
- `__tests__/integration/lib/studio/clone-template.test.ts`: a new demo now has 75 sessions (98 studio rows); the
  expected sessions are the past-week occurrences plus the upcoming ones; the clock-change Monday lists gain the past
  Monday.
- Any other integration test that assumes every session of a freshly created demo is upcoming may add a
  `startsAt: { gt: <now> }` filter to its session lookup, for that reason only.

## Out of scope

- Editing instructors, class images, cancelling a session, one-off sessions, emailing owners about schedule changes,
  admin booking or removing dogs (all per the description).
- A database-level partial unique index for live names and instructor clashes (see Assumptions).
- Warning about unsaved changes when a dialog form is closed with Escape or the backdrop.
- A loading skeleton for the admin pages (the existing pattern is used only where a layout keeps the header; these
  pages render quickly from the server).
- Backfilling past weeks for existing demos.

## Assumptions

- The "placeholder image" for new class types is an existing class image (`senior-dog-gentle-stretch.webp`) with the
  generic alt text, behind one constant (`NEW_CLASS_IMAGE`), until Kit supplies a dedicated one.
- Optional who-for and owner note are stored as empty strings (the columns stay required), and `/classes` hides an
  empty "For" row.
- The live-name uniqueness and instructor clash are enforced by the per-demo studio lock and a check in the same
  transaction, not by a database index: both need partial (and, for the name, expression) indexes that Prisma 7 only
  models with a preview feature, and an unmodelled index would be dropped by the next `migrate dev`.
- The capacity refusal names the upcoming session with the most dogs booked (earliest on a tie), so its "can't go
  below N" is the true minimum.
- The slot-edit flash uses the description's wording ("kept its old time") even when only the class or instructor
  changed.
- Class types keep Remove in each row (Kit's review asked to move only the slot's Remove into its edit dialog, step 18).
- The total-row ceilings (step 17) are 5 times the live caps (60 class types, 200 slots, archived included), with
  their own messages, since removing a row doesn't free room under them. The wording of those messages is the spec
  writer's.
- Attendees are listed in booking order, then dog name.
- "Past" on the week view means started (the description's "upcoming means starting after now").
- The week is chosen with `?week=YYYY-MM-DD` (a Monday); anything else shows the current week.
- The session page lives at `/admin/sessions/[id]`.
- New slot slugs are `<day>-<class slug>`, suffixed when taken. Seeded attendance is marked at the creation time.
- The tab is kept in the address with `history.replaceState` (`?tab=schedule`), so a reload stays on it.
