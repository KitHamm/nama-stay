import "server-only";
import { isDalError, requireOwner } from "@/lib/dal";
import { OWNER_DOG_SELECT, type OwnerDog } from "@/lib/dal/dogs";
import { isRecordId } from "@/lib/bookings/booking-rules";
import { addCalendarDays, londonDateOf, londonWallClockToUtc } from "@/lib/dates/london-time";
import { prisma } from "@/lib/prisma";
import { spotsLeft, TIMETABLE_DAYS } from "@/lib/studio/timetable";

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
			classTypeId: true,
			classType: { select: { slug: true, name: true, ownerAttends: true } },
			instructor: { select: { name: true } },
			_count: { select: { bookingDogs: true } },
		},
	});
	if (!session) return null;
	return {
		id: session.id,
		startsAt: session.startsAt,
		endsAt: session.endsAt,
		capacity: session.capacity,
		spotsLeft: spotsLeft(session.capacity, session._count.bookingDogs),
		classTypeId: session.classTypeId,
		classType: session.classType,
		instructor: session.instructor,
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

export type BookingDogOption = OwnerDog & { alreadyBooked: boolean };

/** The owner's live dogs, oldest first, each marked when it is already in `classSessionId` (by any booking). */
export async function listBookingDogOptions(classSessionId: string): Promise<BookingDogOption[]> {
	const { demoSessionId, ownerUserId } = await ownerScope();
	const dogs = await prisma.dog.findMany({
		where: { demoSessionId, ownerUserId, removedAt: null },
		orderBy: [{ createdAt: "asc" }, { id: "asc" }],
		select: { ...OWNER_DOG_SELECT, bookingDogs: { where: { classSessionId }, select: { id: true } } },
	});
	return dogs.map(({ bookingDogs, ...dog }) => ({ ...dog, alreadyBooked: bookingDogs.length > 0 }));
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
			startsAt: { gt: now, lt: end },
		},
		orderBy: [{ startsAt: "asc" }, { id: "asc" }],
		select: { id: true, startsAt: true, capacity: true, _count: { select: { bookingDogs: true } } },
	});
	// At most a week of one class: four rows, so filtering here is cheap.
	return sessions
		.filter((row) => spotsLeft(row.capacity, row._count.bookingDogs) > 0)
		.slice(0, 3)
		.map((row) => ({ id: row.id, startsAt: row.startsAt }));
}

export type OwnerBooking = {
	id: string;
	startsAt: Date;
	endsAt: Date;
	className: string;
	ownerAttends: boolean;
	instructorName: string;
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
		className: row.classSession.classType.name,
		ownerAttends: row.classSession.classType.ownerAttends,
		instructorName: row.classSession.instructor.name,
		dogs: row.dogs.map((bookingDog) => bookingDog.dog),
	}));
	return {
		upcoming: bookings.filter((booking) => booking.startsAt.getTime() > now.getTime()),
		past: bookings.filter((booking) => booking.startsAt.getTime() <= now.getTime()).reverse(),
	};
}
