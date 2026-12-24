import { prisma } from "@/lib/prisma";
import { HOUR, NOW, bookDogs, makeStudio, type Studio } from "./studio";

// Shared setup for the waitlist integration tests, on top of studio.ts: the owner's two starter dogs, sessions set to a
// capacity and a time, waitlist rows and the demo inbox.

export type WaitlistStudio = Studio & { biscuit: string; juniper: string };

export async function makeWaitlistStudio(ipHash: string): Promise<WaitlistStudio> {
	const studio = await makeStudio(ipHash);
	const dogs = await prisma.dog.findMany({ where: { ownerUserId: studio.ownerId }, orderBy: [{ createdAt: "asc" }, { id: "asc" }] });
	return { ...studio, biscuit: dogs[0].id, juniper: dogs[1].id };
}

export const at = (hours: number) => new Date(NOW.getTime() + hours * HOUR);

const used = new Set<string>();

/**
 * Takes one of the demo's upcoming sessions, empties it and sets its capacity and start (hours from NOW). Each call takes
 * a different session.
 */
export async function makeSession(studio: Studio, { capacity = 2, startsInHours = 48 } = {}) {
	const session = await prisma.classSession.findFirstOrThrow({
		where: { demoSessionId: studio.demoSessionId, startsAt: { gt: NOW }, id: { notIn: [...used] } },
		orderBy: [{ startsAt: "desc" }, { id: "asc" }],
	});
	used.add(session.id);
	await prisma.booking.deleteMany({ where: { classSessionId: session.id } });
	return prisma.classSession.update({
		where: { id: session.id },
		data: { capacity, startsAt: at(startsInHours), endsAt: at(startsInHours + 1) },
		include: { classType: true, instructor: true },
	});
}

/** A session with every spot booked by new regulars, one booking each. */
export async function makeFullSession(studio: Studio, { capacity = 2, startsInHours = 48 } = {}) {
	const session = await makeSession(studio, { capacity, startsInHours });
	for (let i = 0; i < capacity; i++) await bookDogs(studio, session.id, 1, `Filler ${i}`);
	return session;
}

/** A waitlist row written directly. `until` set makes it a held spot. */
export function addEntry(
	studio: Studio,
	sessionId: string,
	dogId: string,
	{ until = null, joinedAt = NOW }: { until?: Date | null; joinedAt?: Date } = {},
) {
	return prisma.waitlistEntry.create({
		data: {
			demoSessionId: studio.demoSessionId,
			classSessionId: sessionId,
			ownerUserId: studio.ownerId,
			dogId,
			joinedAt,
			holdExpiresAt: until,
		},
	});
}

/** A second owner-login dog. */
export function addOwnerDog(studio: Studio, name: string) {
	return prisma.dog.create({
		data: { demoSessionId: studio.demoSessionId, ownerUserId: studio.ownerId, name, breed: "Mutt", ageYears: 2, avatar: 1 },
	});
}

/** The session's waitlist as [dogId, hold deadline or null], oldest first. */
export async function entriesOf(sessionId: string) {
	const rows = await prisma.waitlistEntry.findMany({
		where: { classSessionId: sessionId },
		orderBy: [{ joinedAt: "asc" }, { dog: { createdAt: "asc" } }, { dogId: "asc" }],
	});
	return rows.map((row) => ({ dogId: row.dogId, until: row.holdExpiresAt }));
}

export const bookedCount = (sessionId: string) => prisma.bookingDog.count({ where: { classSessionId: sessionId } });

/** Booked dogs plus held spots: must never exceed capacity. */
export async function takenCount(sessionId: string) {
	const held = await prisma.waitlistEntry.count({ where: { classSessionId: sessionId, holdExpiresAt: { not: null } } });
	return (await bookedCount(sessionId)) + held;
}

export const inbox = (studio: Studio) =>
	prisma.demoEmail.findMany({ where: { demoSessionId: studio.demoSessionId }, orderBy: [{ sentAt: "asc" }, { id: "asc" }] });

export const subjects = async (studio: Studio) => (await inbox(studio)).map((email) => email.subject);
