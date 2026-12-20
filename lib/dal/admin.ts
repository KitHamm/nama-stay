import "server-only";
import { cache } from "react";
import type { Attendance, Weekday } from "@/lib/prisma";
import { isDalError, requireAdmin } from "@/lib/dal";
import { isRecordId } from "@/lib/bookings/booking-rules";
import { prisma } from "@/lib/prisma";
import { compareSlots } from "@/lib/studio/weekdays";

// Every read here is scoped to the admin's own demo session, from the session and never from input. Pages gate with
// requireAdminPage first, so a missing admin here is a bug: fail closed by throwing.
async function adminScope(): Promise<string> {
	const session = await requireAdmin();
	if (isDalError(session)) throw new Error("Admin reads need a signed-in admin");
	return session.user.demoSessionId;
}

export type AdminWeekSession = { id: string; startsAt: Date; endsAt: Date; capacity: number; className: string; bookedDogs: number };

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
			classType: { select: { name: true } },
			_count: { select: { bookingDogs: true } },
		},
	});
	return sessions.map((session) => ({
		id: session.id,
		startsAt: session.startsAt,
		endsAt: session.endsAt,
		capacity: session.capacity,
		className: session.classType.name,
		bookedDogs: session._count.bookingDogs,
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
	ownerName: string;
	dogName: string;
	breed: string;
	notes: string | null;
	attendance: Attendance | null;
};

export type AdminSessionDetail = {
	id: string;
	startsAt: Date;
	endsAt: Date;
	capacity: number;
	className: string;
	instructorName: string;
	attendees: AdminAttendee[];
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
			classType: { select: { name: true } },
			instructor: { select: { name: true } },
			bookingDogs: {
				orderBy: [{ booking: { createdAt: "asc" } }, { dog: { name: "asc" } }, { id: "asc" }],
				select: {
					id: true,
					attendance: true,
					dog: {
						select: { name: true, breed: true, notes: true, ownerName: true, ownerUser: { select: { name: true } } },
					},
				},
			},
		},
	});
	if (!session) return null;
	return {
		id: session.id,
		startsAt: session.startsAt,
		endsAt: session.endsAt,
		capacity: session.capacity,
		className: session.classType.name,
		instructorName: session.instructor.name,
		// Removed dogs stay listed: their past bookings still reference them.
		attendees: session.bookingDogs.map((row) => ({
			id: row.id,
			ownerName: row.dog.ownerUser?.name ?? row.dog.ownerName ?? "",
			dogName: row.dog.name,
			breed: row.dog.breed,
			notes: row.dog.notes,
			attendance: row.attendance,
		})),
	};
});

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
