# Studio schema: plan

## Approach
The studio's content (4 class types, 4 instructors, 15 weekly slots, the fill plan and the studio regulars) lives in
code as one typed constant, `STUDIO_TEMPLATE` in `lib/studio/template.ts`. The database gets four new models, all owned
by a demo session (`ClassType`, `Instructor`, `WeeklySlot`, `ClassSession`), and `createDemoSession` copies the template
into them inside its existing locked transaction, with one bulk insert per model. One pure function,
`generateOccurrences` (`lib/studio/generate-sessions.ts`), turns weekly slots into dated sessions. The clone uses it to
write the sessions, and the studio DAL uses it to compute the signed-out view, so the two always agree. All
Europe/London wall-clock arithmetic goes through one shared helper, `lib/dates/london-time.ts` (standards §3, "Dates"),
built on `Intl` because the project has no date library and doesn't need one. The studio DAL (`lib/dal/studio.ts`)
has three reads. Each returns the caller's demo-session rows when signed in, and the template when signed out (or
expired), in the same shape. The template path never touches the database.

The generation window runs from `now` (exclusive) to the same London wall-clock moment 28 days later (exclusive). A
slot that has already started today is skipped, and its occurrence on day 28 is included, so every slot gets exactly
four sessions (60 in all) whatever the clocks do. This is the one reading of "from the creation time to 28 days ahead"
that gives the same count on every day of the year (see Assumptions).

## Changes at a glance
- Data model: new enum `Weekday`; new models `ClassType`, `Instructor`, `WeeklySlot`, `ClassSession`, each with a
  required `demoSessionId` (`onDelete: Cascade`); `DemoSession` gains their back-relations. One additive migration,
  `studio_schema`. The seed writes nothing (only its comment changes). Details in step 1.
- Dependencies: none (`Intl` does the time-zone work).
- Routes, actions and components: none. New modules: `lib/dates/london-time.ts`, `lib/studio/template.ts`,
  `lib/studio/generate-sessions.ts`, `lib/studio/clone-template.ts`, `lib/dal/studio.ts`. Changed:
  `lib/demo/create-demo-session.ts`, `lib/prisma.ts`, `prisma/schema.prisma`, `prisma/seed.ts` (comment only). Docs:
  `docs/data-model.md`, `docs/feature-list.md`, `docs/project-description.md`, `docs/engineering-conventions.md`.
- Exceptions to the gate: none.

## Build order

In every step, "npm run checks passes" means no errors at all (this feature changes no existing signatures, so the
existing tests and test utilities still type-check).

### 1. Data model and migration
Files: `prisma/schema.prisma` (change), `prisma/migrations/<timestamp>_studio_schema/migration.sql` (new),
`lib/prisma.ts` (change), `prisma/seed.ts` (change)

1. In `prisma/schema.prisma`, add these back-relations to `DemoSession`, after `users User[]`:
   ```prisma
     classTypes    ClassType[]
     instructors   Instructor[]
     weeklySlots   WeeklySlot[]
     classSessions ClassSession[]
   ```
2. Append to the end of `prisma/schema.prisma`:
   ```prisma
   // Days of the week for the repeating schedule. Mapped to JavaScript day numbers in lib/studio/generate-sessions.ts.
   enum Weekday {
     MONDAY
     TUESDAY
     WEDNESDAY
     THURSDAY
     FRIDAY
     SATURDAY
     SUNDAY
   }

   // A kind of class (Puppy Flow, Doga). Copied from STUDIO_TEMPLATE (lib/studio/template.ts) into every demo session, so
   // a visitor's admin edits only reach their own studio. The slug is the stable name across the template and every clone.
   model ClassType {
     id              String         @id @default(cuid())
     demoSessionId   String
     demoSession     DemoSession    @relation(fields: [demoSessionId], references: [id], onDelete: Cascade)
     slug            String
     name            String
     durationMinutes Int
     // Dogs per session. Each dated session snapshots it, so a later edit never shrinks a booked session.
     capacity        Int
     // Doga: the owner joins in. The owner is not counted as a separate spot (owner-attendance is v2).
     ownerAttends    Boolean        @default(false)
     blurb           String
     whoFor          String
     ownerNote       String
     // Public path of the static image (added by public-pages) and its alt text.
     imagePath       String
     imageAlt        String
     // Display order (the template's order).
     position        Int
     createdAt       DateTime       @default(now())
     updatedAt       DateTime       @updatedAt
     weeklySlots     WeeklySlot[]
     sessions        ClassSession[]

     // Also serves as the demoSessionId index: it is the leading column.
     @@unique([demoSessionId, slug])
   }

   // An instructor. Copied per demo session like ClassType.
   model Instructor {
     id            String         @id @default(cuid())
     demoSessionId String
     demoSession   DemoSession    @relation(fields: [demoSessionId], references: [id], onDelete: Cascade)
     slug          String
     name          String
     // Their job title ("Head instructor"), not a login role.
     role          String
     bio           String
     imagePath     String
     imageAlt      String
     position      Int
     createdAt     DateTime       @default(now())
     updatedAt     DateTime       @updatedAt
     weeklySlots   WeeklySlot[]
     sessions      ClassSession[]

     // Also serves as the demoSessionId index: it is the leading column.
     @@unique([demoSessionId, slug])
   }

   // One entry in the repeating weekly schedule. Copied per demo session.
   model WeeklySlot {
     id            String         @id @default(cuid())
     demoSessionId String
     demoSession   DemoSession    @relation(fields: [demoSessionId], references: [id], onDelete: Cascade)
     // Stable name for the slot ("tue-senior"), so the clone and class-booking can match template slots to rows.
     slug          String
     // NoAction, not Restrict: deleting a class type or instructor that is still scheduled fails, but deleting the demo
     // session (which cascades to all of these at once) succeeds, because NoAction is checked at the end of the statement.
     classTypeId   String
     classType     ClassType      @relation(fields: [classTypeId], references: [id], onDelete: NoAction)
     instructorId  String
     instructor    Instructor     @relation(fields: [instructorId], references: [id], onDelete: NoAction)
     weekday       Weekday
     // Europe/London wall-clock start, "HH:MM" (24-hour). Converted to UTC only through lib/dates/london-time.ts.
     startTime     String
     createdAt     DateTime       @default(now())
     updatedAt     DateTime       @updatedAt
     sessions      ClassSession[]

     // Also serves as the demoSessionId index: it is the leading column.
     @@unique([demoSessionId, slug])
     // For the foreign-key checks when class types and instructors are deleted.
     @@index([classTypeId])
     @@index([instructorId])
   }

   // One dated occurrence of a weekly slot. Generated once, when the demo session is created, for the next 28 days. It
   // snapshots its times, capacity and instructor, so editing the slot or class type later never silently moves or
   // shrinks a session someone has booked (admin-timetable decides how edits reach unbooked sessions).
   model ClassSession {
     id            String      @id @default(cuid())
     demoSessionId String
     demoSession   DemoSession @relation(fields: [demoSessionId], references: [id], onDelete: Cascade)
     weeklySlotId  String
     weeklySlot    WeeklySlot  @relation(fields: [weeklySlotId], references: [id], onDelete: NoAction)
     classTypeId   String
     classType     ClassType   @relation(fields: [classTypeId], references: [id], onDelete: NoAction)
     instructorId  String
     instructor    Instructor  @relation(fields: [instructorId], references: [id], onDelete: NoAction)
     // UTC instants of the slot's London wall-clock start and end on that date.
     startsAt      DateTime
     endsAt        DateTime
     capacity      Int
     createdAt     DateTime    @default(now())
     updatedAt     DateTime    @updatedAt

     // At most one session per slot per start time.
     @@unique([weeklySlotId, startsAt])
     // Upcoming sessions for one demo session, in time order.
     @@index([demoSessionId, startsAt])
     @@index([classTypeId])
     @@index([instructorId])
   }
   ```
   Then run `npx prisma format`.
3. Start the databases if needed (`docker compose --env-file .env.local up -d --wait postgres postgres_test`), then run
   `npx prisma migrate dev --name studio_schema`. It is purely additive, so it should create and apply the migration
   without asking anything.
   If it refuses because the shell is non-interactive, create the folder
   `prisma/migrations/<UTC timestamp, YYYYMMDDHHMMSS>_studio_schema/` yourself, generate the SQL into it with
   `npx prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --script -o prisma/migrations/<that folder>/migration.sql`
   (the dev database is at the demo_auth state, so the diff is exactly this feature), then run `npx prisma migrate dev`.
   It must apply that migration and must not create a second one. Log which way it went.
   Check the SQL: it creates the `Weekday` enum and the four tables, the indexes above, and foreign keys with
   `ON DELETE CASCADE` for every `demoSessionId` and `ON DELETE NO ACTION` for the others. It must contain no `DROP`
   and no statement on `User`, `DemoSession` or `LoginAttempt` (back-relations add no columns).
4. Run `npm run generate`.
5. `lib/prisma.ts`: change the enum re-export to
   `export { LoginAttemptKind, Role, Weekday } from "@/generated/client/enums";`.
6. `prisma/seed.ts`: replace line 2 (`// studio-schema adds the template timetable here.`) with
   `// The studio template lives in code (lib/studio/template.ts) and is copied into each demo session when it is created.`
   Change nothing else in the file.

Done when: the migration is applied to the dev database, `npm run db:seed` prints "Nothing to seed yet.", and
`npm run checks` passes.

### 2. London wall-clock helper
Files: `lib/dates/london-time.ts` (new)

The one place that converts between Europe/London wall-clock times and UTC instants. Pure: no imports. Write it as:

```ts
// The studio's clock. Every wall-clock concept (a slot's start, "today") goes through this file, never through
// local-time getters, so the server's own time zone never matters (standards §3).
export const STUDIO_TIME_ZONE = "Europe/London";

/** A date on the London calendar. month is 1 to 12. */
export type CalendarDate = { year: number; month: number; day: number };

type LondonParts = CalendarDate & { hour: number; minute: number; second: number };

const LONDON_PARTS = new Intl.DateTimeFormat("en-GB", {
	timeZone: STUDIO_TIME_ZONE,
	year: "numeric",
	month: "numeric",
	day: "numeric",
	hour: "numeric",
	minute: "numeric",
	second: "numeric",
	hourCycle: "h23",
});

const WALL_CLOCK_TIME = /^([01]\d|2[0-3]):([0-5]\d)$/;

function londonParts(instant: Date): LondonParts {
	const parts = LONDON_PARTS.formatToParts(instant);
	const read = (type: keyof LondonParts) => {
		const part = parts.find((p) => p.type === type);
		if (!part) throw new Error(`Intl returned no ${type} for ${STUDIO_TIME_ZONE}`);
		return Number(part.value);
	};
	return { year: read("year"), month: read("month"), day: read("day"), hour: read("hour"), minute: read("minute"), second: read("second") };
}

/** How far London's clock is ahead of UTC at `instant`, in milliseconds: 0 in winter (GMT), one hour in summer (BST). */
function londonOffsetMs(instant: Date): number {
	const p = londonParts(instant);
	const wallClockAsUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
	// The formatter has no milliseconds, so compare with the instant rounded down to the second.
	return wallClockAsUtc - Math.floor(instant.getTime() / 1000) * 1000;
}

/** The London calendar date at `instant`. */
export function londonDateOf(instant: Date): CalendarDate {
	const { year, month, day } = londonParts(instant);
	return { year, month, day };
}

/** `date` moved by `days` calendar days (negative goes back). */
export function addCalendarDays(date: CalendarDate, days: number): CalendarDate {
	const moved = new Date(Date.UTC(date.year, date.month - 1, date.day + days));
	return { year: moved.getUTCFullYear(), month: moved.getUTCMonth() + 1, day: moved.getUTCDate() };
}

/** Day of the week of `date`: 0 is Sunday, 6 is Saturday (JavaScript's numbering). */
export function dayOfWeek(date: CalendarDate): number {
	return new Date(Date.UTC(date.year, date.month - 1, date.day)).getUTCDay();
}

/** Reads a 24-hour "HH:MM" time. Throws on anything else, so a bad template or row fails loudly. */
export function parseWallClockTime(time: string): { hour: number; minute: number } {
	const match = WALL_CLOCK_TIME.exec(time);
	if (!match) throw new Error(`Invalid wall-clock time "${time}", expected HH:MM`);
	return { hour: Number(match[1]), minute: Number(match[2]) };
}

/**
 * The UTC instant of London wall-clock `time` ("HH:MM") on London date `date`. Correct either side of a clock change.
 * In the hour the clocks skip (spring) a time moves an hour later; in the hour they repeat (autumn) it resolves to the
 * second, GMT, occurrence. The studio has no slots between 01:00 and 02:00, where that happens.
 */
export function londonWallClockToUtc(date: CalendarDate, time: string): Date {
	const { hour, minute } = parseWallClockTime(time);
	const wallClockAsUtc = Date.UTC(date.year, date.month - 1, date.day, hour, minute);
	// First guess with the offset at the wall-clock time read as UTC, then correct with the offset at that guess, which
	// differs only when a clock change falls between the two.
	const guess = wallClockAsUtc - londonOffsetMs(new Date(wallClockAsUtc));
	return new Date(wallClockAsUtc - londonOffsetMs(new Date(guess)));
}
```

Done when: `npm run checks` passes.

### 3. The studio template
Files: `lib/studio/template.ts` (new)

The template as one typed constant, plus the types the DAL returns and a resolver that joins each slot to its class
type and instructor. Pure: its only import is `import type { Weekday } from "@/lib/prisma";` (type-only, so nothing
from Prisma is loaded).

Types (export all of them):
```ts
/** A class type's content, the same in the template and in every demo session's rows (the Prisma field names). */
export type StudioClassType = {
	slug: string;
	name: string;
	durationMinutes: number;
	capacity: number;
	ownerAttends: boolean;
	blurb: string;
	whoFor: string;
	ownerNote: string;
	imagePath: string;
	imageAlt: string;
};

export type StudioInstructor = { slug: string; name: string; role: string; bio: string; imagePath: string; imageAlt: string };

export type TemplateWeeklySlot = {
	slug: string;
	weekday: Weekday;
	/** Europe/London wall clock, "HH:MM". */
	startTime: string;
	classTypeSlug: string;
	instructorSlug: string;
	/** The fill plan for class-booking: spots left in every session of this slot once the regulars' bookings exist. */
	targetSpotsLeft: number;
};

/** A fictional studio regular. class-booking creates them (rows only, no logins) and books them to the fill plan. */
export type TemplateRegular = { ownerName: string; dog: { name: string; breed: string; notes: string | null } };

export type StudioTemplate = {
	classTypes: readonly StudioClassType[];
	instructors: readonly StudioInstructor[];
	weeklySlots: readonly TemplateWeeklySlot[];
	regulars: readonly TemplateRegular[];
};

/** A template slot with its class type and instructor looked up, ready for generateOccurrences. */
export type ResolvedTemplateSlot = TemplateWeeklySlot & {
	classType: StudioClassType;
	instructor: StudioInstructor;
	durationMinutes: number;
};
```

The constant. Array order is display order. The copy is the design's text, verbatim; the alt text is the design's
image description. Write it exactly as:
```ts
// The studio every demo session starts from, and what signed-out visitors see. Copied into the database when a demo
// session is created (lib/studio/clone-template.ts); the seed writes no studio rows.
export const STUDIO_TEMPLATE: StudioTemplate = {
	classTypes: [
		{
			slug: "puppy-flow",
			name: "Puppy Flow",
			durationMinutes: 40,
			capacity: 8,
			ownerAttends: false,
			blurb: "Gentle movement for young dogs. Sit. Settle. Stretch. Nothing is expected of anyone.",
			whoFor: "Puppies from 12 weeks to 12 months, after their second vaccination.",
			ownerNote: "You watch from the edge of the mat.",
			imagePath: "/images/classes/puppy-flow.webp",
			imageAlt: "Two puppies on low sage mats, one mid-stretch, the other asleep. Morning light across a pale wooden floor.",
		},
		{
			slug: "senior-dog-gentle-stretch",
			name: "Senior Dog Gentle Stretch",
			durationMinutes: 45,
			capacity: 6,
			ownerAttends: false,
			blurb: "Slow, supported stretches for dogs who have earned a quieter pace. Thick mats, a warm room, long rests.",
			whoFor: "Dogs aged eight and over, or any dog with stiff hips or joints.",
			ownerNote: "You sit beside the mat, within reach.",
			imagePath: "/images/classes/senior-dog-gentle-stretch.webp",
			imageAlt: "An older grey-muzzled Labrador resting on a thick mat, front paws extended. Warm side light, folded blanket nearby.",
		},
		{
			slug: "anxious-dog-calm-class",
			name: "Anxious Dog Calm Class",
			durationMinutes: 50,
			capacity: 5,
			ownerAttends: false,
			blurb: "A small, dim room. Mats set well apart. No greetings, no hurry. Dogs set the pace and may leave the mat at any time.",
			whoFor: "Dogs who find new places, other dogs or noise difficult.",
			ownerNote: "You stay within sight of your dog throughout.",
			imagePath: "/images/classes/anxious-dog-calm-class.webp",
			imageAlt: "A quiet studio corner with a single mat, soft lamplight, a window blind half drawn. A small terrier lying calmly.",
		},
		{
			slug: "doga",
			name: "Doga",
			durationMinutes: 60,
			capacity: 6,
			ownerAttends: true,
			blurb: "Dog and owner on the mat together. Slow breathing, shared stretches, one shared silence. Your dog will not do the poses. This is expected.",
			whoFor: "Dogs who are relaxed around other dogs, and owners who can sit on the floor.",
			ownerNote: "You join in. Bring a mat or borrow one of ours.",
			imagePath: "/images/classes/doga.webp",
			imageAlt: "An owner in a seated forward fold beside a dog in a long downward stretch, two mats side by side. Soft window light.",
		},
	],
	instructors: [
		{
			slug: "imogen-aldous",
			name: "Imogen Aldous",
			role: "Head instructor",
			bio: "Eleven years of hatha yoga and six of canine massage. Has never raised her voice. Her own dog, Pilot, is a fixture by the radiator.",
			imagePath: "/images/instructors/imogen-aldous.webp",
			imageAlt: "A woman in a neutral linen top kneeling on a mat beside a calm spaniel. Natural light, shallow depth of field.",
		},
		{
			slug: "tomas-varga",
			name: "Tomás Varga",
			role: "Puppy specialist",
			bio: "Former kennel manager. Believes a puppy that falls asleep mid-class has understood the lesson.",
			imagePath: "/images/instructors/tomas-varga.webp",
			imageAlt: "A man seated cross-legged on a mat, a sleeping puppy across his knees. Pale wall behind.",
		},
		{
			slug: "ines-okafor-reid",
			name: "Ines Okafor-Reid",
			role: "Calm class lead",
			bio: "Behaviour-led handling. Speaks quietly, moves slowly and has never once been rushed.",
			imagePath: "/images/instructors/ines-okafor-reid.webp",
			imageAlt: "A woman crouched at a low angle, one hand resting near a wary rescue greyhound. Dim, warm light.",
		},
		{
			slug: "ravi-menon",
			name: "Ravi Menon",
			role: "Senior dog instructor",
			bio: "Physiotherapy background. Specialises in hips, hocks and patience.",
			imagePath: "/images/instructors/ravi-menon.webp",
			imageAlt: "A man in a plain sweater supporting the hind legs of an older retriever mid-stretch. Soft daylight.",
		},
	],
	// The design's schedule. targetSpotsLeft: Tue Senior and Wed Calm full, Thu Puppy 1 left and Fri Doga 2 left (as in
	// the design), the rest partly filled.
	weeklySlots: [
		{ slug: "mon-puppy", weekday: "MONDAY", startTime: "09:30", classTypeSlug: "puppy-flow", instructorSlug: "tomas-varga", targetSpotsLeft: 3 },
		{ slug: "mon-anxious", weekday: "MONDAY", startTime: "18:00", classTypeSlug: "anxious-dog-calm-class", instructorSlug: "ines-okafor-reid", targetSpotsLeft: 2 },
		{ slug: "tue-senior", weekday: "TUESDAY", startTime: "10:00", classTypeSlug: "senior-dog-gentle-stretch", instructorSlug: "ravi-menon", targetSpotsLeft: 0 },
		{ slug: "tue-doga", weekday: "TUESDAY", startTime: "17:30", classTypeSlug: "doga", instructorSlug: "imogen-aldous", targetSpotsLeft: 3 },
		{ slug: "wed-puppy", weekday: "WEDNESDAY", startTime: "09:30", classTypeSlug: "puppy-flow", instructorSlug: "tomas-varga", targetSpotsLeft: 4 },
		{ slug: "wed-anxious", weekday: "WEDNESDAY", startTime: "11:00", classTypeSlug: "anxious-dog-calm-class", instructorSlug: "ines-okafor-reid", targetSpotsLeft: 0 },
		{ slug: "wed-doga", weekday: "WEDNESDAY", startTime: "18:30", classTypeSlug: "doga", instructorSlug: "imogen-aldous", targetSpotsLeft: 3 },
		{ slug: "thu-senior", weekday: "THURSDAY", startTime: "10:00", classTypeSlug: "senior-dog-gentle-stretch", instructorSlug: "ravi-menon", targetSpotsLeft: 2 },
		{ slug: "thu-puppy", weekday: "THURSDAY", startTime: "17:30", classTypeSlug: "puppy-flow", instructorSlug: "tomas-varga", targetSpotsLeft: 1 },
		{ slug: "fri-anxious", weekday: "FRIDAY", startTime: "09:30", classTypeSlug: "anxious-dog-calm-class", instructorSlug: "ines-okafor-reid", targetSpotsLeft: 3 },
		{ slug: "fri-doga", weekday: "FRIDAY", startTime: "17:00", classTypeSlug: "doga", instructorSlug: "imogen-aldous", targetSpotsLeft: 2 },
		{ slug: "sat-puppy", weekday: "SATURDAY", startTime: "09:00", classTypeSlug: "puppy-flow", instructorSlug: "tomas-varga", targetSpotsLeft: 2 },
		{ slug: "sat-doga", weekday: "SATURDAY", startTime: "10:30", classTypeSlug: "doga", instructorSlug: "imogen-aldous", targetSpotsLeft: 4 },
		{ slug: "sat-senior", weekday: "SATURDAY", startTime: "12:00", classTypeSlug: "senior-dog-gentle-stretch", instructorSlug: "ravi-menon", targetSpotsLeft: 3 },
		{ slug: "sun-doga", weekday: "SUNDAY", startTime: "10:00", classTypeSlug: "doga", instructorSlug: "imogen-aldous", targetSpotsLeft: 2 },
	],
	// The design's fictional regulars, one dog each. Enough dogs to fill the largest booked count (Thu Puppy, 7 of 8).
	regulars: [
		{ ownerName: "Priya Nair", dog: { name: "Mochi", breed: "Shiba Inu", notes: "Likes the end of the mat." } },
		{ ownerName: "Tom Hale", dog: { name: "Gus", breed: "Labrador", notes: "Stiff back left hip." } },
		{ ownerName: "Ada Brennan", dog: { name: "Pepper", breed: "Whippet", notes: "Prefers a blanket." } },
		{ ownerName: "Jonas Weber", dog: { name: "Otto", breed: "Dachshund", notes: null } },
		{ ownerName: "Sofia Reyes", dog: { name: "Luna", breed: "Cockapoo", notes: "Excited at first, then not." } },
		{ ownerName: "Callum Reid", dog: { name: "Bramble", breed: "Spaniel", notes: null } },
		{ ownerName: "Hana Ito", dog: { name: "Juno", breed: "Greyhound", notes: "Nervous of doors." } },
		{ ownerName: "Eli Moss", dog: { name: "Moss", breed: "Labrador", notes: "Eleven years old." } },
		{ ownerName: "Rosa Lindqvist", dog: { name: "Kiki", breed: "Pug", notes: "Snores." } },
		{ ownerName: "Dev Patel", dog: { name: "Wren", breed: "Collie cross", notes: null } },
		{ ownerName: "Noor Haddad", dog: { name: "Basil", breed: "Terrier", notes: "Needs space at the start." } },
		{ ownerName: "Greta Holm", dog: { name: "Nell", breed: "Lurcher", notes: null } },
	],
};
```

The resolver:
```ts
/**
 * Each weekly slot joined to its class type and instructor. Throws when a slot names a slug the template doesn't have,
 * so a broken template fails demo creation (and the signed-out view) loudly rather than dropping a class.
 */
export function resolveTemplateSlots(template: StudioTemplate = STUDIO_TEMPLATE): ResolvedTemplateSlot[] {
	return template.weeklySlots.map((slot) => {
		const classType = template.classTypes.find((c) => c.slug === slot.classTypeSlug);
		const instructor = template.instructors.find((i) => i.slug === slot.instructorSlug);
		if (!classType || !instructor) throw new Error(`Template slot ${slot.slug} names a class type or instructor that is not in the template`);
		return { ...slot, classType, instructor, durationMinutes: classType.durationMinutes };
	});
}
```

If Prettier rewraps the long lines, that is fine: run `npm run format` on the file and keep its output.

Done when: `npm run checks` passes.

### 4. Session generation
Files: `lib/studio/generate-sessions.ts` (new)

Pure. Imports: `import type { Weekday } from "@/lib/prisma";` and `addCalendarDays`, `dayOfWeek`, `londonDateOf`,
`londonWallClockToUtc` from `@/lib/dates/london-time`.

```ts
/** How far ahead sessions are generated, in days. A demo lives 24 hours, so they are never topped up. */
export const SESSION_HORIZON_DAYS = 28;

const MINUTE_MS = 60_000;

const WEEKDAY_NUMBER: Record<Weekday, number> = {
	SUNDAY: 0,
	MONDAY: 1,
	TUESDAY: 2,
	WEDNESDAY: 3,
	THURSDAY: 4,
	FRIDAY: 5,
	SATURDAY: 6,
};

/** What generation needs from a slot. Template slots and database rows both fit. */
export type SlotForGeneration = { weekday: Weekday; startTime: string; durationMinutes: number };

export type Occurrence<S extends SlotForGeneration> = { slot: S; startsAt: Date; endsAt: Date };

/**
 * Every dated occurrence of the weekly slots from `now` (exclusive) to the same London wall-clock moment
 * SESSION_HORIZON_DAYS days later (exclusive), sorted by start time, then by slot order. A slot that has already started
 * today is skipped and its occurrence on day 28 is included instead, so each slot has exactly four, whatever the clocks
 * do. Start times are London wall clock converted to UTC per date, so they stay right across a clock change.
 */
export function generateOccurrences<S extends SlotForGeneration>(slots: readonly S[], now: Date): Occurrence<S>[] {
	const today = londonDateOf(now);
	const occurrences: Occurrence<S>[] = [];
	for (let offset = 0; offset <= SESSION_HORIZON_DAYS; offset++) {
		const date = addCalendarDays(today, offset);
		const weekday = dayOfWeek(date);
		for (const slot of slots) {
			if (WEEKDAY_NUMBER[slot.weekday] !== weekday) continue;
			const startsAt = londonWallClockToUtc(date, slot.startTime);
			// Already started: only possible today.
			if (startsAt.getTime() <= now.getTime()) continue;
			// Day 28 is the same weekday as today. Its occurrence is inside the window only if today's has already started.
			if (offset === SESSION_HORIZON_DAYS && londonWallClockToUtc(today, slot.startTime).getTime() > now.getTime()) continue;
			occurrences.push({ slot, startsAt, endsAt: new Date(startsAt.getTime() + slot.durationMinutes * MINUTE_MS) });
		}
	}
	// Array.prototype.sort is stable, so occurrences at the same time keep their slot order.
	return occurrences.sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime());
}
```

Done when: `npm run checks` passes.

### 5. Clone the template into each new demo session
Files: `lib/studio/clone-template.ts` (new), `lib/demo/create-demo-session.ts` (change)

1. `lib/studio/clone-template.ts`:
   ```ts
   import type { prisma } from "@/lib/prisma";
   import { generateOccurrences } from "@/lib/studio/generate-sessions";
   import { resolveTemplateSlots, STUDIO_TEMPLATE } from "@/lib/studio/template";

   // The transaction client from createDemoSession fits this, as does the prisma singleton.
   type StudioDb = Pick<typeof prisma, "classType" | "instructor" | "weeklySlot" | "classSession">;

   function idsBySlug(rows: { id: string; slug: string }[]): Map<string, string> {
   	return new Map(rows.map((row) => [row.slug, row.id]));
   }

   function idFor(ids: Map<string, string>, slug: string): string {
   	const id = ids.get(slug);
   	if (!id) throw new Error(`Studio clone has no row for slug ${slug}`);
   	return id;
   }

   /**
    * Copies the studio template into `demoSessionId`: its class types, instructors and weekly slots, and every session
    * from `now` to 28 days ahead. Runs inside createDemoSession's transaction and advisory lock, so a failure leaves no
    * demo session behind. One bulk insert per model keeps the lock short.
    */
   export async function cloneStudioTemplate(db: StudioDb, demoSessionId: string, now: Date): Promise<void> {
   	const slots = resolveTemplateSlots();
   	const classTypes = await db.classType.createManyAndReturn({
   		data: STUDIO_TEMPLATE.classTypes.map((classType, position) => ({ ...classType, position, demoSessionId })),
   		select: { id: true, slug: true },
   	});
   	const instructors = await db.instructor.createManyAndReturn({
   		data: STUDIO_TEMPLATE.instructors.map((instructor, position) => ({ ...instructor, position, demoSessionId })),
   		select: { id: true, slug: true },
   	});
   	const classTypeIds = idsBySlug(classTypes);
   	const instructorIds = idsBySlug(instructors);
   	const weeklySlots = await db.weeklySlot.createManyAndReturn({
   		data: slots.map((slot) => ({
   			demoSessionId,
   			slug: slot.slug,
   			weekday: slot.weekday,
   			startTime: slot.startTime,
   			classTypeId: idFor(classTypeIds, slot.classType.slug),
   			instructorId: idFor(instructorIds, slot.instructor.slug),
   		})),
   		select: { id: true, slug: true },
   	});
   	const weeklySlotIds = idsBySlug(weeklySlots);
   	await db.classSession.createMany({
   		data: generateOccurrences(slots, now).map(({ slot, startsAt, endsAt }) => ({
   			demoSessionId,
   			weeklySlotId: idFor(weeklySlotIds, slot.slug),
   			classTypeId: idFor(classTypeIds, slot.classType.slug),
   			instructorId: idFor(instructorIds, slot.instructor.slug),
   			startsAt,
   			endsAt,
   			capacity: slot.classType.capacity,
   		})),
   	});
   }
   ```
   Rows are matched back by slug, not by position, because `createManyAndReturn` doesn't promise to return rows in
   insert order. Put that reason in a one-line comment above `idsBySlug`.
2. `lib/demo/create-demo-session.ts`:
   - add `import { cloneStudioTemplate } from "@/lib/studio/clone-template";` below the prisma import
   - replace the line `// studio-schema clones the template timetable here, inside this transaction.` with:
     ```ts
     		// The visitor's private studio, in the same transaction: there is never a demo session without one.
     		await cloneStudioTemplate(tx, demoSession.id, now);
     ```
   - in the JSDoc of `createDemoSession`, after the first sentence, add: `Its studio is copied from the template in the
     same transaction.`
   No other change: a failure inside the transaction rolls it back and is already caught by `createDemoAccount`, which
   returns the generic server error.

Done when: `npm run checks` passes and `npm run test:integration:silent` passes (the existing demo-session tests now
run the clone inside every creation, including the concurrent ones).

### 6. Studio DAL
Files: `lib/dal/studio.ts` (new)

Three reads, the same shape signed in and signed out. Uses `getSignedInUser()` from `@/lib/dal` (null when signed out
or the demo has expired), so the demo session id always comes from the server session.

```ts
import "server-only";
import { getSignedInUser } from "@/lib/dal";
import { prisma } from "@/lib/prisma";
import { generateOccurrences } from "@/lib/studio/generate-sessions";
import { resolveTemplateSlots, STUDIO_TEMPLATE, type StudioClassType, type StudioInstructor } from "@/lib/studio/template";

// Signed in (owner or admin): the visitor's own demo session's rows, filtered by the session's demoSessionId and never by
// input. Signed out or expired: the template, computed in code, without touching the database. Same shape either way, so
// pages never branch on it.

export type UpcomingSession = {
	id: string;
	startsAt: Date;
	endsAt: Date;
	capacity: number;
	classType: Pick<StudioClassType, "slug" | "name" | "durationMinutes" | "ownerAttends">;
	instructor: Pick<StudioInstructor, "slug" | "name">;
};

export async function listClassTypes(): Promise<StudioClassType[]> {
	const user = await getSignedInUser();
	if (!user) return STUDIO_TEMPLATE.classTypes.map((classType) => ({ ...classType }));
	return prisma.classType.findMany({
		where: { demoSessionId: user.demoSessionId },
		orderBy: { position: "asc" },
		select: {
			slug: true,
			name: true,
			durationMinutes: true,
			capacity: true,
			ownerAttends: true,
			blurb: true,
			whoFor: true,
			ownerNote: true,
			imagePath: true,
			imageAlt: true,
		},
	});
}

export async function listInstructors(): Promise<StudioInstructor[]> {
	// Same pattern: template copies when signed out; else findMany on prisma.instructor where demoSessionId, orderBy
	// position asc, select slug, name, role, bio, imagePath, imageAlt.
}

/** Sessions starting after `now`, in time order. Signed out, they are computed from the template at full capacity. */
export async function listUpcomingSessions(now: Date = new Date()): Promise<UpcomingSession[]> {
	const user = await getSignedInUser();
	if (!user) {
		return generateOccurrences(resolveTemplateSlots(), now).map(({ slot, startsAt, endsAt }) => ({
			// Not a database id (the template has no rows), but stable for a slot and start time, so it works as a list key.
			id: `template-${slot.slug}-${startsAt.toISOString()}`,
			startsAt,
			endsAt,
			capacity: slot.classType.capacity,
			classType: {
				slug: slot.classType.slug,
				name: slot.classType.name,
				durationMinutes: slot.classType.durationMinutes,
				ownerAttends: slot.classType.ownerAttends,
			},
			instructor: { slug: slot.instructor.slug, name: slot.instructor.name },
		}));
	}
	return prisma.classSession.findMany({
		where: { demoSessionId: user.demoSessionId, startsAt: { gt: now } },
		orderBy: [{ startsAt: "asc" }, { id: "asc" }],
		select: {
			id: true,
			startsAt: true,
			endsAt: true,
			capacity: true,
			classType: { select: { slug: true, name: true, durationMinutes: true, ownerAttends: true } },
			instructor: { select: { slug: true, name: true } },
		},
	});
}
```
Write `listInstructors` in full, following `listClassTypes`. Don't re-export these from `lib/dal/index.ts`: consumers
import `@/lib/dal/studio`, which keeps Prisma out of the modules that only need the auth helpers.

Done when: `npm run checks` passes.

### 7. Docs
Files: `docs/data-model.md` (change), `docs/feature-list.md` (change), `docs/project-description.md` (change),
`docs/engineering-conventions.md` (change)

1. `docs/data-model.md`: insert this section before the paragraph that starts "Expiry:":
   ```markdown
   ### The studio

   The studio's content lives in code: `STUDIO_TEMPLATE` in `lib/studio/template.ts` (class types, instructors, the
   weekly slots, the fill plan and the studio regulars). The seed writes no studio rows. Creating a demo session copies
   the template into it, inside the creation transaction, so every demo session has its own studio and an admin's edits
   reach no one else.

   - **`ClassType`**: slug, name, duration, capacity, owner-attends flag (Doga), blurb, who it is for, owner note, image
     path and alt text, display position.
   - **`Instructor`**: slug, name, role (job title), bio, image path and alt text, display position.
   - **`WeeklySlot`**: class type, instructor, weekday and a Europe/London wall-clock start time (`"HH:MM"`).
   - **`ClassSession`**: one dated occurrence of a slot. It snapshots its start and end (UTC), capacity and instructor,
     so later edits to the slot or class type never silently move or shrink a booked session. Unique on slot and start.

   Slugs (`puppy-flow`, `imogen-aldous`, `tue-senior`) are unique per demo session and the same in the template and
   every clone. Sessions are generated once, at creation, for the next 28 days: each slot's next four occurrences
   (`lib/studio/generate-sessions.ts`). A demo lives 24 hours, so they are never topped up. Wall-clock times are
   converted only in `lib/dates/london-time.ts`.

   Reads go through `lib/dal/studio.ts`: a signed-in visitor gets their own demo session's rows; a signed-out visitor
   gets the template, computed in code at full capacity, in the same shape. Studio writes arrive with admin-timetable.
   Deleting a class type, instructor or slot that sessions still use fails (`NO ACTION`); deleting the demo session
   removes all of them.

   ```
2. `docs/feature-list.md`:
   - studio-schema row, "What it does" cell: `Studio data model and the template studio in code: class types, instructors,
     weekly schedule and dated sessions (generated 4 weeks ahead when a demo session is created), capacities; copied
     into every demo session`
   - demo-maintenance row, "What it does" cell: `Scheduled job: purge demo sessions past their expiry. No regeneration
     job: a demo's sessions are generated 4 weeks ahead when it is created, and it lives 24 hours`
3. `docs/project-description.md`, line 75: replace `class sessions have a capacity of 8 dogs (6 for Doga)` with
   `each class type has its own capacity (Puppy Flow 8, Senior Dog Gentle Stretch 6, Anxious Dog Calm Class 5, Doga 6)`.
   Leave the rest of the line as it is.
4. `docs/engineering-conventions.md`: add this bullet at the end:
   ```markdown
   - **Studio times:** slots are Europe/London wall-clock times and sessions are stored in UTC. Convert only with
     `lib/dates/london-time.ts` (built on `Intl`, no date library), never with local-time getters.
   ```

Done when: `npm run checks` and `npm run format:check` pass.

## Behaviour the tests must cover

London time (`lib/dates/london-time.ts`, unit):
- `londonWallClockToUtc` gives 10:00 UTC for a winter date and 09:00 UTC for a summer date at "10:00", and is right on
  both 2026 clock-change days (29 March, 25 October) and the days either side.
- `londonDateOf` uses the London date, not UTC's (for example 23:30 UTC on a summer evening is the next day).
- `parseWallClockTime` rejects malformed times ("9:30", "24:00", "", "10:60").

Generation (`generateOccurrences`, unit):
- The template gives exactly 60 occurrences, 4 per slot, for a `now` on any weekday, including a `now` whose 28-day
  window crosses a clock change.
- Every occurrence keeps its slot's London wall-clock start on its own date across a clock change (the UTC hour moves).
- A slot that has already started today (or starts exactly at `now`) is not generated today, and its occurrence 28 days
  ahead is. A slot later today is generated today and not on day 28. Nothing starts at or after the same wall-clock
  moment 28 days later.
- `endsAt` is `startsAt` plus the class duration; results are in start order.
- `now` near midnight uses London's date (late evening UTC in summer).

Template (unit): every slot names an existing class type and instructor; slugs are unique; 4 class types with the
design's durations and capacities (Doga owner-attends); 4 instructors; 15 slots; every `targetSpotsLeft` is between 0
and the class capacity, with Tue Senior and Wed Calm at 0, Thu Puppy at 1 and Fri Doga at 2; there are enough regulars
to fill the largest booked count. `resolveTemplateSlots` throws for a slot naming an unknown slug.

Cloning (integration, real database):
- Creating a demo session creates 4 class types, 4 instructors, 15 slots and the sessions for the next 28 days, with
  the right Europe/London times, including with a `now` whose window crosses a clock change.
- Each session's capacity, class type, instructor, slot and times match the template; there is at most one session per
  slot per start (inserting a duplicate fails).
- Refused creations (hourly limit, live cap) create no studio rows. A failure while cloning leaves no demo session and
  no logins, and `createDemoAccount` returns the generic server error.
- Two demo sessions' studios are independent: changing one's class type or session isn't visible in the other's.
- Deleting a demo session removes all of its studio rows and none of another's.
- Deleting a class type or instructor that slots or sessions still use fails.
- The existing concurrency tests still hold with the clone in the transaction.

DAL (`lib/dal/studio.ts`):
- Signed out (and expired): returns the template class types and instructors in template order, and upcoming sessions
  computed from the template at full capacity, without any database call.
- Signed in (owner and admin): returns only the caller's demo session's rows; never another demo session's.
- Upcoming sessions are those starting after `now`, in time order.
- The signed-out view matches a fresh clone's sessions (created with the same `now`) in shape, times, capacities, class
  types and instructors (ids differ).

Seed: `npm run db:seed` still creates no rows, and `prisma/seed.ts` writes no studio rows.

## Out of scope
- Dogs, bookings and creating the regulars (class-booking uses `regulars` and `targetSpotsLeft`; it may extend
  `cloneStudioTemplate` to book them in the same transaction).
- Any UI, and the image files at the template's `imagePath`s (public-pages).
- Studio writes and edit rules, and a DAL read of the weekly slots (admin-timetable).
- Spots left per session (needs bookings; class-booking and timetable).
- The purge job (demo-maintenance); there is no regeneration job.
- Cancelled and one-off sessions (v1); `ClassSession.weeklySlotId` is required until then.
- Database CHECK constraints on `startTime` format, capacity and duration: the template is typed and
  `parseWallClockTime` fails loudly; admin-timetable validates its input with Zod.

## Assumptions
- The 28-day window ends at the same London wall-clock moment 28 days after creation, so a slot already past today
  gets its day-28 occurrence and every demo starts with exactly 60 sessions. ("About 60" in the description; this
  makes it always 60.)
- A session starting exactly at `now` counts as started.
- Fill plan for the slots the design leaves to its random fill: Mon Puppy 3, Mon Calm 2, Tue Doga 3, Wed Puppy 4,
  Wed Doga 3, Thu Senior 2, Fri Calm 3, Sat Puppy 2, Sat Doga 4, Sat Senior 3, Sun Doga 2 spots left.
- The regulars are the design's 12 owners paired in order with its 12 dogs (name, breed, notes; an empty note is
  `null`). The design gives them no age.
- Weekly slots get a slug too (`tue-senior`, from the design's slot ids), unique per demo session, so the clone and
  class-booking can match template slots to rows. The description names slugs only for class types and instructors.
- Class types and instructors get a `position` column for display order (the template's order).
- Image paths are `/images/classes/<slug>.webp` and `/images/instructors/<slug>.webp`; public-pages adds the files and
  may change the paths in the template.
- The instructor's `role` field is a job title, kept under the description's name.
- Relations from slots and sessions to class types, instructors and slots use `NO ACTION`, so they block deletion of
  anything still in use but let the demo-session cascade through.
- An expired demo session sees the template, as a signed-out visitor does (`getSignedInUser` returns null for it).
- `docs/project-description.md`'s "8 dogs (6 for Doga)" is updated, since the description says these capacities
  replace it.
