import { prisma } from "@/lib/prisma";
import { HOUR, NOW, type Studio } from "./studio";

// Shared setup for the special session integration tests, on top of studio.ts.

/** An instructor with nothing on the timetable, so a test controls every clash. */
export function freeInstructor(studio: Studio, name = "Tess Freeman") {
	return prisma.instructor.create({
		data: {
			demoSessionId: studio.demoSessionId,
			slug: name.toLowerCase().replace(/\s+/g, "-"),
			name,
			role: "Guest instructor",
			bio: "Fictional.",
			imagePath: "/x.webp",
			imageAlt: "x",
			position: 20,
		},
	});
}

export const classTypeBySlug = (studio: Studio, slug: string) =>
	prisma.classType.findUniqueOrThrow({ where: { demoSessionId_slug: { demoSessionId: studio.demoSessionId, slug } } });

/** The special every new demo starts with. */
export const seededSpecial = (studio: Studio) =>
	prisma.classSession.findFirstOrThrow({ where: { demoSessionId: studio.demoSessionId, templateSlug: "long-lie-down" } });

export const specialsOf = (studio: Studio) =>
	prisma.classSession.findMany({ where: { demoSessionId: studio.demoSessionId, weeklySlotId: null }, orderBy: { startsAt: "asc" } });

type SpecialRow = {
	title?: string;
	note?: string | null;
	classTypeId?: string;
	instructorId?: string;
	startsAt?: Date;
	minutes?: number;
	capacity?: number;
	cancelledAt?: Date | null;
};

/** A special written directly: by default a 60 minute Doga one-off, two days ahead, with a free instructor. */
export async function makeSpecial(studio: Studio, over: SpecialRow = {}) {
	const startsAt = over.startsAt ?? new Date(NOW.getTime() + 48 * HOUR);
	const instructorId =
		over.instructorId ??
		(await prisma.instructor.findFirst({ where: { demoSessionId: studio.demoSessionId, slug: "tess-freeman" } }))?.id ??
		(await freeInstructor(studio)).id;
	return prisma.classSession.create({
		data: {
			demoSessionId: studio.demoSessionId,
			title: over.title ?? "Solstice Stretch",
			note: over.note === undefined ? "Bring a lantern." : over.note,
			classTypeId: over.classTypeId ?? (await classTypeBySlug(studio, "doga")).id,
			instructorId,
			startsAt,
			endsAt: new Date(startsAt.getTime() + (over.minutes ?? 60) * 60_000),
			capacity: over.capacity ?? 6,
			cancelledAt: over.cancelledAt ?? null,
		},
	});
}
