import "server-only";
import { isDalError, requireOwner } from "@/lib/dal";
import { OWNER_DOG_SELECT, type OwnerDog } from "@/lib/dal/dogs";
import { isRecordId, specialDetailsKey } from "@/lib/bookings/booking-rules";
import { addCalendarDays, londonDateOf, londonWallClockToUtc } from "@/lib/dates/london-time";
import { prisma } from "@/lib/prisma";
import { sessionName } from "@/lib/studio/session-name";
import { spotsLeft, TIMETABLE_DAYS } from "@/lib/studio/timetable";
import { HELD_SPOT_WHERE, ownerPlaceOf, type OwnerPlace, WAITLIST_ORDER } from "@/lib/waitlist/waitlist-rules";

// A held spot takes a place like a booked dog: it counts in every spots-left figure until the job or a write ends it.
const HELD_SPOT_COUNT = { where: HELD_SPOT_WHERE } as const;

// The signed-in owner's bookings and the booking page's reads, from the session and never from input. Pages gate with
// requireOwnerPage first, so a missing owner here is a bug: fail closed by throwing, as lib/dal/dogs.ts does.
async function ownerScope(): Promise<{ demoSessionId: string; ownerUserId: string }> {
	const session = await requireOwner();
	if (isDalError(session)) throw new Error("Booking reads need a signed-in owner");
	return { demoSessionId: session.user.demoSessionId, ownerUserId: session.user.id };
}

export type BookingSession = {
	id: string;
	startsAt: Date;
	endsAt: Date;
	capacity: number;
	spotsLeft: number;
	classTypeId: string;
	classType: { slug: string; name: string; ownerAttends: boolean };
	instructor: { name: string };
	/** The studio cancelled it. */
	cancelled?: boolean;
	/** Only for a special: its own title and note, and the details the booking form must send back as shown. */
	special?: { title: string; note: string | null; detailsKey: string };
};

/** A session in the owner's demo, or null when the id isn't one (another demo's looks the same: missing). */
export async function findBookingSession(id: string): Promise<BookingSession | null> {
	const { demoSessionId } = await ownerScope();
	if (!isRecordId(id)) return null;
	const session = await prisma.classSession.findFirst({
		where: { id, demoSessionId },
		select: {
			id: true,
			startsAt: true,
			endsAt: true,
			capacity: true,
			cancelledAt: true,
			classTypeId: true,
			instructorId: true,
			title: true,
			note: true,
			classType: { select: { slug: true, name: true, ownerAttends: true } },
			instructor: { select: { name: true } },
			_count: { select: { bookingDogs: true, waitlistEntries: HELD_SPOT_COUNT } },
		},
	});
	if (!session) return null;
	return {
		id: session.id,
		startsAt: session.startsAt,
		endsAt: session.endsAt,
		capacity: session.capacity,
		spotsLeft: spotsLeft(session.capacity, session._count.bookingDogs + session._count.waitlistEntries),
		classTypeId: session.classTypeId,
		classType: session.classType,
		instructor: session.instructor,
		...(session.cancelledAt ? { cancelled: true } : {}),
		...(session.title
			? {
					special: {
						title: session.title,
						note: session.note,
						detailsKey: specialDetailsKey(session),
					},
				}
			: {}),
	};
}

/** The session id for a slot link's pair in the owner's demo, or null. (slot, start) is unique per demo. */
export async function findSessionIdBySlot(slotSlug: string, startsAt: Date): Promise<string | null> {
	const { demoSessionId } = await ownerScope();
	const session = await prisma.classSession.findFirst({
		where: { demoSessionId, startsAt, weeklySlot: { slug: slotSlug } },
		select: { id: true },
	});
	return session?.id ?? null;
}

/** Looked up by template special slug, for the signed-out link to a special (which names it, not its date). */
export async function findSessionIdByTemplateSlug(templateSlug: string): Promise<string | null> {
	const { demoSessionId } = await ownerScope();
	const session = await prisma.classSession.findFirst({
		where: { demoSessionId, templateSlug },
		select: { id: true },
	});
	return session?.id ?? null;
}

export type BookingDogOption = OwnerDog & { alreadyBooked: boolean; place?: OwnerPlace };

/**
 * The owner's live dogs, oldest first, each marked when it is already in `classSessionId` (by any booking) and when it has
 * a place on that session's waitlist.
 */
export async function listBookingDogOptions(classSessionId: string, now: Date = new Date()): Promise<BookingDogOption[]> {
	const { demoSessionId, ownerUserId } = await ownerScope();
	const dogs = await prisma.dog.findMany({
		where: { demoSessionId, ownerUserId, removedAt: null },
		orderBy: [{ createdAt: "asc" }, { id: "asc" }],
		select: {
			...OWNER_DOG_SELECT,
			bookingDogs: { where: { classSessionId }, select: { id: true } },
			waitlistEntries: { where: { classSessionId }, select: { holdExpiresAt: true } },
		},
	});
	return dogs.map(({ bookingDogs, waitlistEntries, ...dog }) => {
		const place = waitlistEntries[0] ? ownerPlaceOf(waitlistEntries[0], now) : undefined;
		return { ...dog, alreadyBooked: bookingDogs.length > 0, ...(place ? { place } : {}) };
	});
}

/** Up to 3 other sessions of the same class with spots, from now to the end of the timetable's seven London days. */
export async function listAlternativeSessions(
	session: Pick<BookingSession, "id" | "classTypeId">,
	now: Date,
): Promise<{ id: string; startsAt: Date }[]> {
	const { demoSessionId } = await ownerScope();
	const end = londonWallClockToUtc(addCalendarDays(londonDateOf(now), TIMETABLE_DAYS), "00:00");
	const sessions = await prisma.classSession.findMany({
		where: {
			demoSessionId,
			classTypeId: session.classTypeId,
			id: { not: session.id },
			cancelledAt: null,
			startsAt: { gt: now, lt: end },
			// The list shows only dates, so a special would look like an ordinary session.
			weeklySlotId: { not: null },
		},
		orderBy: [{ startsAt: "asc" }, { id: "asc" }],
		select: { id: true, startsAt: true, capacity: true, _count: { select: { bookingDogs: true, waitlistEntries: HELD_SPOT_COUNT } } },
	});
	// At most a week of one class: four rows, so filtering here is cheap.
	return sessions
		.filter((row) => spotsLeft(row.capacity, row._count.bookingDogs + row._count.waitlistEntries) > 0)
		.slice(0, 3)
		.map((row) => ({ id: row.id, startsAt: row.startsAt }));
}

export type OwnerWaitlistEntry = {
	id: string;
	sessionId: string;
	startsAt: Date;
	endsAt: Date;
	className: string;
	ownerAttends: boolean;
	dog: { id: string; name: string; avatar: number };
	place: { kind: "waiting"; number: number } | { kind: "held"; until: Date };
};

/** The owner's dogs waiting for, or holding a spot in, sessions that haven't started: soonest session first, then line order. */
export async function listOwnerWaitlist(now: Date): Promise<OwnerWaitlistEntry[]> {
	const { demoSessionId, ownerUserId } = await ownerScope();
	const rows = await prisma.waitlistEntry.findMany({
		where: { demoSessionId, ownerUserId, classSession: { startsAt: { gt: now } } },
		orderBy: [{ classSession: { startsAt: "asc" } }, ...WAITLIST_ORDER],
		select: {
			id: true,
			holdExpiresAt: true,
			dog: { select: { id: true, name: true, avatar: true } },
			classSession: {
				select: {
					id: true,
					startsAt: true,
					endsAt: true,
					title: true,
					classType: { select: { name: true, ownerAttends: true } },
					// The line: only waiting dogs have a number, held spots are not in it.
					waitlistEntries: { where: { holdExpiresAt: null }, orderBy: WAITLIST_ORDER, select: { id: true } },
				},
			},
		},
	});
	const entries: OwnerWaitlistEntry[] = [];
	for (const row of rows) {
		// A hold past its deadline is not shown: the job will end it.
		const place = ownerPlaceOf(row, now);
		if (!place) continue;
		const { classSession } = row;
		const number = classSession.waitlistEntries.findIndex((entry) => entry.id === row.id) + 1;
		entries.push({
			id: row.id,
			sessionId: classSession.id,
			startsAt: classSession.startsAt,
			endsAt: classSession.endsAt,
			className: sessionName(classSession),
			ownerAttends: classSession.classType.ownerAttends,
			dog: row.dog,
			place: place.kind === "waiting" ? { kind: "waiting", number } : { kind: "held", until: place.until },
		});
	}
	return entries;
}

export type OwnerBooking = {
	id: string;
	startsAt: Date;
	endsAt: Date;
	className: string;
	ownerAttends: boolean;
	instructorName: string;
	/** The studio cancelled its session: the row shows a Cancelled badge and no Cancel button. */
	cancelled: boolean;
	dogs: { id: string; name: string; avatar: number }[];
};

/** The owner's bookings: upcoming (not started) soonest first, and past (started) most recent first. */
export async function listOwnerBookings(now: Date): Promise<{ upcoming: OwnerBooking[]; past: OwnerBooking[] }> {
	const { demoSessionId, ownerUserId } = await ownerScope();
	const rows = await prisma.booking.findMany({
		where: { demoSessionId, ownerUserId },
		orderBy: [{ classSession: { startsAt: "asc" } }, { createdAt: "asc" }],
		select: {
			id: true,
			classSession: {
				select: {
					startsAt: true,
					endsAt: true,
					cancelledAt: true,
					title: true,
					classType: { select: { name: true, ownerAttends: true } },
					instructor: { select: { name: true } },
				},
			},
			// Not filtered by removedAt: past rows keep a removed dog's name and avatar.
			dogs: { orderBy: { dog: { createdAt: "asc" } }, select: { dog: { select: { id: true, name: true, avatar: true } } } },
		},
	});
	const bookings: OwnerBooking[] = rows.map((row) => ({
		id: row.id,
		startsAt: row.classSession.startsAt,
		endsAt: row.classSession.endsAt,
		className: sessionName(row.classSession),
		ownerAttends: row.classSession.classType.ownerAttends,
		instructorName: row.classSession.instructor.name,
		cancelled: Boolean(row.classSession.cancelledAt),
		dogs: row.dogs.map((bookingDog) => bookingDog.dog),
	}));
	return {
		upcoming: bookings.filter((booking) => booking.startsAt.getTime() > now.getTime()),
		past: bookings.filter((booking) => booking.startsAt.getTime() <= now.getTime()).reverse(),
	};
}
