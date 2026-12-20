import { prisma } from "@/lib/prisma";
import { createDemoSession } from "@/lib/demo/create-demo-session";

// Shared setup for the admin-timetable integration tests: a real demo session (studio, regulars, past week) made at a
// fixed time, forms, and bookings.

/** Wednesday 3 June 2026, 13:00 London. The tests freeze the clock here (Date only). */
export const NOW = new Date("2026-06-03T12:00:00Z");
export const HOUR = 3_600_000;

export type Studio = { demoSessionId: string; ownerId: string; adminId: string };

export async function makeStudio(ipHash: string, now: Date = NOW): Promise<Studio> {
	const result = await createDemoSession(ipHash, now);
	if (result.status !== "created") throw new Error("expected created");
	const users = await prisma.user.findMany({ where: { demoSessionId: result.demoSessionId } });
	return {
		demoSessionId: result.demoSessionId,
		ownerId: users.find((u) => u.role === "OWNER")!.id,
		adminId: users.find((u) => u.role === "ADMIN")!.id,
	};
}

export function sessionFor(studio: Studio, role: "OWNER" | "ADMIN") {
	return { user: { id: role === "OWNER" ? studio.ownerId : studio.adminId, role, demoSessionId: studio.demoSessionId } };
}

export function formData(values: Record<string, string | undefined>): FormData {
	const data = new FormData();
	for (const [key, value] of Object.entries(values)) if (value !== undefined) data.set(key, value);
	return data;
}

export const classTypeValues = (over: Record<string, string | undefined> = {}) => ({
	name: "Sunrise Stretch",
	blurb: "A calm start to the day.",
	whoFor: "",
	ownerNote: "",
	durationMinutes: "45",
	capacity: "8",
	...over,
});

/** Books `count` new fictional dogs (regulars) into a session, as one booking. Returns the BookingDog ids. */
export async function bookDogs(studio: Studio, sessionId: string, count: number, label = "Extra"): Promise<string[]> {
	const dogs = await Promise.all(
		Array.from({ length: count }, (_, i) =>
			prisma.dog.create({
				data: {
					demoSessionId: studio.demoSessionId,
					ownerName: `${label} Owner ${i}`,
					name: `${label} Dog ${i}`,
					breed: "Mutt",
					ageYears: 2,
					avatar: 1,
				},
			}),
		),
	);
	const booking = await prisma.booking.create({
		data: { demoSessionId: studio.demoSessionId, classSessionId: sessionId, ownerUserId: null },
	});
	await prisma.bookingDog.createMany({
		data: dogs.map((dog) => ({
			demoSessionId: studio.demoSessionId,
			bookingId: booking.id,
			classSessionId: sessionId,
			dogId: dog.id,
		})),
	});
	const rows = await prisma.bookingDog.findMany({ where: { bookingId: booking.id }, select: { id: true } });
	return rows.map((row) => row.id);
}

/**
 * Removes the fill plan's bookings from a class type's upcoming sessions and returns those sessions, earliest first, so a
 * test starts from sessions it can book into. Past sessions keep their bookings.
 */
export async function clearUpcomingBookings(studio: Studio, classTypeId: string, now: Date = NOW) {
	await prisma.booking.deleteMany({
		where: { demoSessionId: studio.demoSessionId, classSession: { classTypeId, startsAt: { gt: now } } },
	});
	return prisma.classSession.findMany({
		where: { demoSessionId: studio.demoSessionId, classTypeId, startsAt: { gt: now } },
		orderBy: [{ startsAt: "asc" }, { id: "asc" }],
	});
}
