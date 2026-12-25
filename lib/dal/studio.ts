import "server-only";
import { cache } from "react";
import { getSignedInUser } from "@/lib/dal";
import { prisma } from "@/lib/prisma";
import { fillCount } from "@/lib/studio/fill-plan";
import { generateOccurrences, templateSpecialOccurrence } from "@/lib/studio/generate-sessions";
import {
	resolveTemplateSlots,
	resolveTemplateSpecials,
	STUDIO_TEMPLATE,
	type StudioClassType,
	type StudioInstructor,
} from "@/lib/studio/template";
import { HELD_SPOT_WHERE, strongestPlace, type OwnerPlace } from "@/lib/waitlist/waitlist-rules";

// Signed in (owner or admin): the visitor's own demo session's rows, filtered by the session's demoSessionId and never by
// input. Signed out or expired: the template, computed in code, without touching the database. Same shape either way, so
// pages never branch on it.

/** What makes a session a special: its own title and note. Weekly sessions don't have it. */
export type SpecialDetails = { title: string; note: string | null; templateSlug: string | null };

export type UpcomingSession = {
	id: string;
	startsAt: Date;
	endsAt: Date;
	capacity: number;
	classType: Pick<StudioClassType, "slug" | "name" | "durationMinutes" | "ownerAttends">;
	instructor: Pick<StudioInstructor, "slug" | "name">;
	// Only set for a special, and only when there is one: the signed-out and signed-in objects must have the same keys.
	special?: SpecialDetails;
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

/**
 * The fields a signed-out session shares, whether it comes from a weekly slot or a special. Each caller adds `slotSlug`, and a
 * special its `special`.
 */
function signedOutSession(
	entry: { slug: string; capacity: number; targetSpotsLeft: number; classType: StudioClassType; instructor: StudioInstructor },
	startsAt: Date,
	endsAt: Date,
) {
	return {
		// Not a database id (the template has no rows), but stable for a slot and start time, so it works as a list key.
		id: `template-${entry.slug}-${startsAt.toISOString()}`,
		startsAt,
		endsAt,
		capacity: entry.capacity,
		classType: {
			slug: entry.classType.slug,
			name: entry.classType.name,
			durationMinutes: entry.classType.durationMinutes,
			ownerAttends: entry.classType.ownerAttends,
		},
		instructor: { slug: entry.instructor.slug, name: entry.instructor.name },
		bookedDogs: fillCount(entry.capacity, entry.targetSpotsLeft),
	};
}

/** Sessions starting after `now`, in time order. Signed out, they are computed from the template, with the fill plan's bookings. */
export async function listUpcomingSessions(now: Date = new Date()): Promise<TimetableSession[]> {
	const user = await getSignedInUser();
	if (!user) {
		const weekly = generateOccurrences(resolveTemplateSlots(), now).map(({ slot, startsAt, endsAt }) => ({
			...signedOutSession({ ...slot, capacity: slot.classType.capacity }, startsAt, endsAt),
			slotSlug: slot.slug,
		}));
		const specials = resolveTemplateSpecials().map((special) => {
			const { startsAt, endsAt } = templateSpecialOccurrence(special, now);
			return {
				...signedOutSession(special, startsAt, endsAt),
				// A special has no weekly slot, so its signed-out Book link is named by its template slug.
				slotSlug: null,
				special: { title: special.title, note: special.note, templateSlug: special.slug },
			};
		});
		return [...weekly, ...specials].sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime());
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
			title: true,
			note: true,
			templateSlug: true,
			_count: { select: { bookingDogs: true, waitlistEntries: { where: HELD_SPOT_WHERE } } },
			// The signed-in login's own places only: an admin has none.
			waitlistEntries: { where: { ownerUserId: user.id }, select: { holdExpiresAt: true } },
		},
	});
	return rows.map(({ weeklySlot, title, note, templateSlug, _count, waitlistEntries, cancelledAt, ...session }) => {
		const ownerPlace = strongestPlace(waitlistEntries, now);
		return {
			...session,
			slotSlug: weeklySlot?.slug ?? null,
			bookedDogs: _count.bookingDogs + _count.waitlistEntries,
			// Only set when there is one: the signed-out and signed-in objects must have the same keys.
			...(ownerPlace ? { ownerPlace } : {}),
			...(cancelledAt ? { cancelled: true } : {}),
			...(title ? { special: { title, note, templateSlug } } : {}),
		};
	});
}
