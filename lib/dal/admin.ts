import "server-only";
import { cache } from "react";
import type { Attendance, Weekday } from "@/lib/prisma";
import { isDalError, requireAdmin } from "@/lib/dal";
import { isRecordId } from "@/lib/bookings/booking-rules";
import { prisma } from "@/lib/prisma";
import { calendarDateKey, londonDateOf } from "@/lib/dates/london-time";
import { sessionWindowEnd } from "@/lib/studio/generate-sessions";
import { sessionName } from "@/lib/studio/session-name";
import { countsAsBooked } from "@/lib/admin/studio-rules";
import { compareSlots } from "@/lib/studio/weekdays";
import { WAITLIST_ORDER } from "@/lib/waitlist/waitlist-rules";

// Every read here is scoped to the admin's own demo session, from the session and never from input. Pages gate with
// requireAdminPage first, so a missing admin here is a bug: fail closed by throwing.
async function adminScope(): Promise<string> {
	const session = await requireAdmin();
	if (isDalError(session)) throw new Error("Admin reads need a signed-in admin");
	return session.user.demoSessionId;
}

export type AdminWeekSession = {
	id: string;
	startsAt: Date;
	endsAt: Date;
	capacity: number;
	className: string;
	bookedDogs: number;
	/** The studio cancelled it: the week card says so and shows no count. */
	cancelled?: boolean;
	/** Only for a special: the class type's name, shown under its own title. */
	special?: { classTypeName: string };
};

/** Every session (any slot, archived or not) starting in [from, to), in time order. */
export async function listAdminWeekSessions(from: Date, to: Date): Promise<AdminWeekSession[]> {
	const demoSessionId = await adminScope();
	const sessions = await prisma.classSession.findMany({
		where: { demoSessionId, startsAt: { gte: from, lt: to } },
		orderBy: [{ startsAt: "asc" }, { id: "asc" }],
		select: {
			id: true,
			startsAt: true,
			endsAt: true,
			capacity: true,
			cancelledAt: true,
			title: true,
			classType: { select: { name: true } },
			_count: { select: { bookingDogs: true } },
		},
	});
	return sessions.map((session) => ({
		id: session.id,
		startsAt: session.startsAt,
		endsAt: session.endsAt,
		capacity: session.capacity,
		className: sessionName(session),
		bookedDogs: session._count.bookingDogs,
		...(session.cancelledAt ? { cancelled: true } : {}),
		...(session.title ? { special: { classTypeName: session.classType.name } } : {}),
	}));
}

/** The first and last session start in the demo, or null when it has none. */
export async function getAdminSessionRange(): Promise<{ first: Date; last: Date } | null> {
	const demoSessionId = await adminScope();
	const range = await prisma.classSession.aggregate({
		where: { demoSessionId },
		_min: { startsAt: true },
		_max: { startsAt: true },
	});
	if (!range._min.startsAt || !range._max.startsAt) return null;
	return { first: range._min.startsAt, last: range._max.startsAt };
}

export type AdminAttendee = {
	id: string;
	/** The booking the row's dog is on: cancelling it cancels every dog listed in bookingDogNames. */
	bookingId: string;
	ownerName: string;
	dogName: string;
	bookingDogNames: string[];
	breed: string;
	notes: string | null;
	attendance: Attendance | null;
};

export type AdminWaitlistRow = {
	id: string;
	ownerName: string;
	dogName: string;
	/** Set for a spot held for the dog; null while it waits in line. */
	heldUntil: Date | null;
};

export type AdminSessionDetail = {
	id: string;
	startsAt: Date;
	endsAt: Date;
	capacity: number;
	className: string;
	instructorName: string;
	/** The studio cancelled the session: its page is read-only, with no attendance, cancel or waitlist. */
	cancelled: boolean;
	attendees: AdminAttendee[];
	/** Held spots first, then the line; each in line order. */
	waitlist: AdminWaitlistRow[];
	/** Only for a special: the class type's name and the note, shown under the title. */
	special?: { classTypeName: string; note: string | null };
};

/**
 * A session of the admin's demo with its booked dogs, or null (a made-up id and another demo's look the same). Cached per
 * request, so generateMetadata and the session page share one read.
 */
export const findAdminSession = cache(async (id: string): Promise<AdminSessionDetail | null> => {
	const demoSessionId = await adminScope();
	if (!isRecordId(id)) return null;
	const session = await prisma.classSession.findFirst({
		where: { id, demoSessionId },
		select: {
			id: true,
			startsAt: true,
			endsAt: true,
			capacity: true,
			cancelledAt: true,
			title: true,
			note: true,
			classType: { select: { name: true } },
			instructor: { select: { name: true } },
			bookingDogs: {
				orderBy: [{ booking: { createdAt: "asc" } }, { dog: { name: "asc" } }, { id: "asc" }],
				select: {
					id: true,
					bookingId: true,
					attendance: true,
					dog: {
						select: { name: true, breed: true, notes: true, ownerName: true, ownerUser: { select: { name: true } } },
					},
				},
			},
			waitlistEntries: {
				orderBy: WAITLIST_ORDER,
				select: {
					id: true,
					holdExpiresAt: true,
					dog: { select: { name: true } },
					ownerUser: { select: { name: true } },
				},
			},
		},
	});
	if (!session) return null;
	const dogNamesByBooking = new Map<string, string[]>();
	for (const row of session.bookingDogs) {
		const names = dogNamesByBooking.get(row.bookingId) ?? [];
		names.push(row.dog.name);
		dogNamesByBooking.set(row.bookingId, names);
	}
	const waitlistRows = session.waitlistEntries.map((entry) => ({
		id: entry.id,
		ownerName: entry.ownerUser.name,
		dogName: entry.dog.name,
		heldUntil: entry.holdExpiresAt,
	}));
	return {
		id: session.id,
		startsAt: session.startsAt,
		endsAt: session.endsAt,
		capacity: session.capacity,
		className: sessionName(session),
		instructorName: session.instructor.name,
		cancelled: Boolean(session.cancelledAt),
		...(session.title ? { special: { classTypeName: session.classType.name, note: session.note } } : {}),
		// Removed dogs stay listed: their past bookings still reference them.
		attendees: session.bookingDogs.map((row) => ({
			id: row.id,
			bookingId: row.bookingId,
			bookingDogNames: dogNamesByBooking.get(row.bookingId) ?? [row.dog.name],
			ownerName: row.dog.ownerUser?.name ?? row.dog.ownerName ?? "",
			dogName: row.dog.name,
			breed: row.dog.breed,
			notes: row.dog.notes,
			attendance: row.attendance,
		})),
		waitlist: [...waitlistRows.filter((row) => row.heldUntil !== null), ...waitlistRows.filter((row) => row.heldUntil === null)],
	};
});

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
export async function listAdminSpecials(now: Date): Promise<AdminSpecial[]> {
	const demoSessionId = await adminScope();
	const rows = await prisma.classSession.findMany({
		where: { demoSessionId, weeklySlotId: null, cancelledAt: null, startsAt: { gt: now } },
		orderBy: [{ startsAt: "asc" }, { id: "asc" }],
		select: {
			id: true,
			title: true,
			note: true,
			startsAt: true,
			endsAt: true,
			capacity: true,
			_count: { select: { bookingDogs: true, waitlistEntries: true } },
			classType: { select: { id: true, name: true } },
			instructor: { select: { id: true, name: true } },
		},
	});
	return rows.map((row) => ({
		id: row.id,
		// The check constraint means a special always has a title, so this is never the empty string.
		title: row.title ?? "",
		note: row.note,
		startsAt: row.startsAt,
		endsAt: row.endsAt,
		capacity: row.capacity,
		bookedDogs: row._count.bookingDogs,
		locked: countsAsBooked(row._count),
		classType: row.classType,
		instructor: row.instructor,
	}));
}

/** The dates a special can be on, as "YYYY-MM-DD": today to the end of the demo's own window. The action has the final say. */
export async function getSpecialDateRange(now: Date): Promise<{ min: string; max: string }> {
	const demoSessionId = await adminScope();
	const { createdAt } = await prisma.demoSession.findUniqueOrThrow({ where: { id: demoSessionId }, select: { createdAt: true } });
	return {
		min: calendarDateKey(londonDateOf(now)),
		max: calendarDateKey(londonDateOf(sessionWindowEnd(createdAt))),
	};
}

export type AdminClassType = {
	id: string;
	name: string;
	blurb: string;
	whoFor: string;
	ownerNote: string;
	durationMinutes: number;
	capacity: number;
	ownerAttends: boolean;
};

/** Live class types in display order. */
export async function listAdminClassTypes(): Promise<AdminClassType[]> {
	const demoSessionId = await adminScope();
	return prisma.classType.findMany({
		where: { demoSessionId, archivedAt: null },
		orderBy: [{ position: "asc" }, { id: "asc" }],
		select: {
			id: true,
			name: true,
			blurb: true,
			whoFor: true,
			ownerNote: true,
			durationMinutes: true,
			capacity: true,
			ownerAttends: true,
		},
	});
}

export type AdminSlot = {
	id: string;
	weekday: Weekday;
	startTime: string;
	classType: { id: string; name: string };
	instructor: { id: string; name: string };
};

/** Live weekly slots, Monday first, then by start time. */
export async function listAdminSlots(): Promise<AdminSlot[]> {
	const demoSessionId = await adminScope();
	const slots = await prisma.weeklySlot.findMany({
		where: { demoSessionId, archivedAt: null },
		select: {
			id: true,
			weekday: true,
			startTime: true,
			classType: { select: { id: true, name: true } },
			instructor: { select: { id: true, name: true } },
		},
	});
	return slots.sort(compareSlots);
}

/** The demo's instructors (the template's four), for the slot form. */
export async function listAdminInstructors(): Promise<{ id: string; name: string }[]> {
	const demoSessionId = await adminScope();
	return prisma.instructor.findMany({
		where: { demoSessionId },
		orderBy: [{ position: "asc" }, { id: "asc" }],
		select: { id: true, name: true },
	});
}
