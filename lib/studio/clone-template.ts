import type { prisma } from "@/lib/prisma";
import { generateOccurrences } from "@/lib/studio/generate-sessions";
import { resolveTemplateSlots, STUDIO_TEMPLATE } from "@/lib/studio/template";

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
