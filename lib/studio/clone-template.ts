import { randomUUID } from "node:crypto";
import type { prisma } from "@/lib/prisma";
import { generateOccurrences, generatePastWeekOccurrences, templateSpecialOccurrence } from "@/lib/studio/generate-sessions";
import { fillCount, regularsForSlot } from "@/lib/studio/fill-plan";
import { resolveTemplateSlots, resolveTemplateSpecials, STUDIO_TEMPLATE } from "@/lib/studio/template";

// The transaction client from createDemoSession fits this, as does the prisma singleton.
type StudioDb = Pick<typeof prisma, "classType" | "instructor" | "weeklySlot" | "classSession">;

// Rows are matched back by slug, not by position, because createManyAndReturn doesn't promise to return rows in insert order.
function idsBySlug(rows: { id: string; slug: string }[]): Map<string, string> {
	return new Map(rows.map((row) => [row.slug, row.id]));
}

function idFor(ids: Map<string, string>, slug: string): string {
	const id = ids.get(slug);
	if (!id) throw new Error(`Studio clone has no row for slug ${slug}`);
	return id;
}

/**
 * Copies the studio template into `demoSessionId`: its class types, instructors and weekly slots, every session
 * from 7 days before `now` to 28 days ahead, and the template's specials (one date each, 8 to 14 days ahead). Runs inside createDemoSession's transaction and advisory lock, so a failure leaves no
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
		data: [...generatePastWeekOccurrences(slots, now), ...generateOccurrences(slots, now)].map(({ slot, startsAt, endsAt }) => ({
			demoSessionId,
			weeklySlotId: idFor(weeklySlotIds, slot.slug),
			classTypeId: idFor(classTypeIds, slot.classType.slug),
			instructorId: idFor(instructorIds, slot.instructor.slug),
			startsAt,
			endsAt,
			capacity: slot.classType.capacity,
		})),
	});
	// The template's specials: one-off sessions with no weekly slot, each with its own title, note, length and capacity.
	await db.classSession.createMany({
		data: resolveTemplateSpecials().map((special) => {
			const { startsAt, endsAt } = templateSpecialOccurrence(special, now);
			return {
				demoSessionId,
				title: special.title,
				note: special.note,
				templateSlug: special.slug,
				classTypeId: idFor(classTypeIds, special.classType.slug),
				instructorId: idFor(instructorIds, special.instructor.slug),
				startsAt,
				endsAt,
				capacity: special.capacity,
			};
		}),
	});
}

type DogDb = Pick<typeof prisma, "dog">;

/**
 * Gives the demo session's owner login the template's starter dogs. Runs in createDemoSession's transaction, after the
 * studio clone. Each gets a createdAt a millisecond after the one before, so the oldest-first list keeps the template order.
 */
export async function createStarterDogs(db: DogDb, demoSessionId: string, ownerUserId: string, now: Date): Promise<void> {
	await db.dog.createMany({
		data: STUDIO_TEMPLATE.starterDogs.map((dog, index) => ({
			...dog,
			demoSessionId,
			ownerUserId,
			createdAt: new Date(now.getTime() + index),
		})),
	});
}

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
	// Slots and specials share one rotation of regulars, so a special continues the slots' order.
	const fills = new Map(
		[...STUDIO_TEMPLATE.weeklySlots, ...STUDIO_TEMPLATE.specials].map((entry, index) => [
			entry.slug,
			{ index, targetSpotsLeft: entry.targetSpotsLeft },
		]),
	);
	const sessions = await db.classSession.findMany({
		where: { demoSessionId },
		select: { id: true, capacity: true, templateSlug: true, weeklySlot: { select: { slug: true } } },
	});
	const bookings: { id: string; demoSessionId: string; classSessionId: string; createdAt: Date }[] = [];
	const bookingDogs: { demoSessionId: string; bookingId: string; classSessionId: string; dogId: string }[] = [];
	for (const session of sessions) {
		const slug = session.weeklySlot?.slug ?? session.templateSlug;
		const fill = slug ? fills.get(slug) : undefined;
		if (!fill) throw new Error(`Regulars clone has no template slot or special ${slug}`);
		const count = fillCount(session.capacity, fill.targetSpotsLeft);
		for (const regular of regularsForSlot(fill.index, count, regularDogIds.length)) {
			const bookingId = randomUUID();
			bookings.push({ id: bookingId, demoSessionId, classSessionId: session.id, createdAt: now });
			bookingDogs.push({ demoSessionId, bookingId, classSessionId: session.id, dogId: regularDogIds[regular] });
		}
	}
	await db.booking.createMany({ data: bookings });
	await db.bookingDog.createMany({ data: bookingDogs });
}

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
