import "server-only";
import { cache } from "react";
import { getSignedInUser } from "@/lib/dal";
import { prisma } from "@/lib/prisma";
import { fillCount } from "@/lib/studio/fill-plan";
import { generateOccurrences } from "@/lib/studio/generate-sessions";
import { resolveTemplateSlots, STUDIO_TEMPLATE, type StudioClassType, type StudioInstructor } from "@/lib/studio/template";
import { HELD_SPOT_WHERE, strongestPlace, type OwnerPlace } from "@/lib/waitlist/waitlist-rules";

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

// Cached per request, so a layout and the page beneath it that both need the class types read them once.
export const listClassTypes = cache(async (): Promise<StudioClassType[]> => {
	const user = await getSignedInUser();
	if (!user) return STUDIO_TEMPLATE.classTypes.map((classType) => ({ ...classType }));
	return prisma.classType.findMany({
		// Archived class types leave the lists; their kept sessions still show (listUpcomingSessions doesn't filter on it).
		where: { demoSessionId: user.demoSessionId, archivedAt: null },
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
});

export async function listInstructors(): Promise<StudioInstructor[]> {
	const user = await getSignedInUser();
	if (!user) return STUDIO_TEMPLATE.instructors.map((instructor) => ({ ...instructor }));
	return prisma.instructor.findMany({
		where: { demoSessionId: user.demoSessionId },
		orderBy: { position: "asc" },
		select: {
			slug: true,
			name: true,
			role: true,
			bio: true,
			imagePath: true,
			imageAlt: true,
		},
	});
}

/**
 * A timetable session: its slot's slug (the signed-out Book link), how many spots are taken (booked dogs plus held spots),
 * and, for a signed-in owner with a place in it, that place. `cancelled` is set only when the studio cancelled the session.
 */
export type TimetableSession = UpcomingSession & {
	/** Null for a special session, which has no weekly slot. */
	slotSlug: string | null;
	bookedDogs: number;
	ownerPlace?: OwnerPlace["kind"];
	cancelled?: boolean;
};

/** Sessions starting after `now`, in time order. Signed out, they are computed from the template, with the fill plan's bookings. */
export async function listUpcomingSessions(now: Date = new Date()): Promise<TimetableSession[]> {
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
			slotSlug: slot.slug,
			bookedDogs: fillCount(slot.classType.capacity, slot.targetSpotsLeft),
		}));
	}
	const rows = await prisma.classSession.findMany({
		where: { demoSessionId: user.demoSessionId, startsAt: { gt: now } },
		orderBy: [{ startsAt: "asc" }, { id: "asc" }],
		select: {
			id: true,
			startsAt: true,
			endsAt: true,
			capacity: true,
			cancelledAt: true,
			classType: { select: { slug: true, name: true, durationMinutes: true, ownerAttends: true } },
			instructor: { select: { slug: true, name: true } },
			weeklySlot: { select: { slug: true } },
			_count: { select: { bookingDogs: true, waitlistEntries: { where: HELD_SPOT_WHERE } } },
			// The signed-in login's own places only: an admin has none.
			waitlistEntries: { where: { ownerUserId: user.id }, select: { holdExpiresAt: true } },
		},
	});
	return rows.map(({ weeklySlot, _count, waitlistEntries, cancelledAt, ...session }) => {
		const ownerPlace = strongestPlace(waitlistEntries, now);
		return {
			...session,
			slotSlug: weeklySlot?.slug ?? null,
			bookedDogs: _count.bookingDogs + _count.waitlistEntries,
			// Only set when there is one: the signed-out and signed-in objects must have the same keys.
			...(ownerPlace ? { ownerPlace } : {}),
			...(cancelledAt ? { cancelled: true } : {}),
		};
	});
}
