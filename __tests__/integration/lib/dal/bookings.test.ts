import { beforeEach, describe, expect, it, vi } from "vitest";

const { auth } = vi.hoisted(() => ({ auth: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/auth", () => ({ auth }));
vi.mock("next-auth", () => ({ CredentialsSignin: class CredentialsSignin extends Error {} }));
vi.mock("next/navigation", () => ({
	redirect: (to: string) => {
		throw new Error(`REDIRECT:${to}`);
	},
}));

const { prisma } = await import("@/lib/prisma");
const { createDemoSession } = await import("@/lib/demo/create-demo-session");
const { findBookingSession, findSessionIdBySlot, listBookingDogOptions, listAlternativeSessions, listOwnerBookings } =
	await import("@/lib/dal/bookings");
const { resetDatabase } = await import("../../../utils/db");

const NOW = new Date("2026-12-19T12:00:00Z");
const HOUR = 3_600_000;

type Studio = { demoSessionId: string; ownerId: string; adminId: string };

async function makeStudio(ipHash: string): Promise<Studio> {
	const result = await createDemoSession(ipHash, NOW);
	if (result.status !== "created") throw new Error("expected created");
	const users = await prisma.user.findMany({ where: { demoSessionId: result.demoSessionId } });
	return {
		demoSessionId: result.demoSessionId,
		ownerId: users.find((u) => u.role === "OWNER")!.id,
		adminId: users.find((u) => u.role === "ADMIN")!.id,
	};
}

const signInAs = (studio: Studio, role: "OWNER" | "ADMIN" = "OWNER") =>
	auth.mockResolvedValue({ user: { id: role === "OWNER" ? studio.ownerId : studio.adminId, role, demoSessionId: studio.demoSessionId } });

async function book(studio: Studio, sessionId: string, dogIds: string[], ownerUserId: string | null = studio.ownerId) {
	return prisma.booking.create({
		data: {
			demoSessionId: studio.demoSessionId,
			classSessionId: sessionId,
			ownerUserId,
			dogs: { create: dogIds.map((dogId) => ({ dogId, demoSessionId: studio.demoSessionId, classSessionId: sessionId })) },
		},
	});
}

const ownerDogs = (studio: Studio) =>
	prisma.dog.findMany({ where: { ownerUserId: studio.ownerId }, orderBy: [{ createdAt: "asc" }, { id: "asc" }] });

/** An empty, future session in the studio (existing bookings dropped), for a given start. */
async function freshSession(studio: Studio, index: number, startsAt: Date, capacity = 6) {
	const sessions = await prisma.classSession.findMany({ where: { demoSessionId: studio.demoSessionId }, orderBy: { id: "asc" } });
	const session = sessions[index];
	await prisma.booking.deleteMany({ where: { classSessionId: session.id } });
	return prisma.classSession.update({
		where: { id: session.id },
		data: { startsAt, endsAt: new Date(startsAt.getTime() + HOUR), capacity },
	});
}

describe("bookings DAL against the database", () => {
	let mine: Studio;
	let theirs: Studio;

	beforeEach(async () => {
		vi.clearAllMocks();
		await resetDatabase();
		mine = await makeStudio("ip-1");
		theirs = await makeStudio("ip-2");
		signInAs(mine);
	});

	describe("findBookingSession", () => {
		it("returns the session with its class, instructor and spots left from the booked dogs", async () => {
			const session = await freshSession(mine, 0, new Date(NOW.getTime() + 24 * HOUR), 6);
			const [biscuit] = await ownerDogs(mine);
			await book(mine, session.id, [biscuit.id]);
			const found = await findBookingSession(session.id);
			expect(found).toMatchObject({ id: session.id, capacity: 6, spotsLeft: 5, classTypeId: session.classTypeId });
			expect(found?.classType.name).toEqual(expect.any(String));
			expect(found?.instructor.name).toEqual(expect.any(String));
		});

		it("counts regulars' dogs in the spots left", async () => {
			const found = await prisma.classSession.findFirstOrThrow({
				where: { demoSessionId: mine.demoSessionId, weeklySlot: { slug: "tue-senior" } },
			});
			expect((await findBookingSession(found.id))?.spotsLeft).toBe(0);
		});

		it("never goes below 0 spots left", async () => {
			const session = await freshSession(mine, 0, new Date(NOW.getTime() + 24 * HOUR), 6);
			const regulars = await prisma.dog.findMany({ where: { demoSessionId: mine.demoSessionId, ownerUserId: null }, take: 3 });
			await book(
				mine,
				session.id,
				regulars.map((d) => d.id),
				null,
			);
			await prisma.classSession.update({ where: { id: session.id }, data: { capacity: 1 } });
			expect((await findBookingSession(session.id))?.spotsLeft).toBe(0);
		});

		it("returns null for another demo's session, a made-up id and an over-long id", async () => {
			const other = await prisma.classSession.findFirstOrThrow({ where: { demoSessionId: theirs.demoSessionId } });
			expect(await findBookingSession(other.id)).toBeNull();
			expect(await findBookingSession("nope")).toBeNull();
			expect(await findBookingSession("x".repeat(100))).toBeNull();
		});

		it("fails closed for the admin and a signed-out visitor", async () => {
			const session = await prisma.classSession.findFirstOrThrow({ where: { demoSessionId: mine.demoSessionId } });
			signInAs(mine, "ADMIN");
			await expect(findBookingSession(session.id)).rejects.toThrow();
			auth.mockResolvedValue(null);
			await expect(findBookingSession(session.id)).rejects.toThrow();
		});
	});

	describe("findSessionIdBySlot", () => {
		it("resolves a slot and start to the visitor's own session", async () => {
			const own = await prisma.classSession.findFirstOrThrow({
				where: { demoSessionId: mine.demoSessionId, weeklySlotId: { not: null } },
				include: { weeklySlot: true },
			});
			expect(await findSessionIdBySlot(own.weeklySlot!.slug, own.startsAt)).toBe(own.id);
		});

		it("does not resolve into another demo, even for the same slot and start", async () => {
			const own = await prisma.classSession.findFirstOrThrow({
				where: { demoSessionId: mine.demoSessionId, weeklySlotId: { not: null } },
				include: { weeklySlot: true },
			});
			signInAs(theirs);
			const id = await findSessionIdBySlot(own.weeklySlot!.slug, own.startsAt);
			const theirOwn = await prisma.classSession.findFirst({
				where: { demoSessionId: theirs.demoSessionId, startsAt: own.startsAt, weeklySlot: { slug: own.weeklySlot!.slug } },
			});
			expect(id).toBe(theirOwn?.id ?? null);
			expect(id).not.toBe(own.id);
		});

		it("returns null for an unknown slug or an unmatched start", async () => {
			const own = await prisma.classSession.findFirstOrThrow({
				where: { demoSessionId: mine.demoSessionId, weeklySlotId: { not: null } },
				include: { weeklySlot: true },
			});
			expect(await findSessionIdBySlot("nope", own.startsAt)).toBeNull();
			expect(await findSessionIdBySlot(own.weeklySlot!.slug, new Date(own.startsAt.getTime() + 1))).toBeNull();
		});
	});

	describe("listBookingDogOptions", () => {
		it("lists the owner's live dogs, oldest first, and marks dogs already in the session", async () => {
			const session = await freshSession(mine, 0, new Date(NOW.getTime() + 24 * HOUR));
			const [biscuit, juniper] = await ownerDogs(mine);
			await book(mine, session.id, [biscuit.id]);
			const options = await listBookingDogOptions(session.id);
			expect(options.map((o) => [o.name, o.alreadyBooked])).toEqual([
				["Biscuit", true],
				["Juniper", false],
			]);
			expect(juniper.id).toBe(options[1].id);
		});

		it("excludes removed dogs, regulars, the admin's dogs and other demos' dogs", async () => {
			const session = await freshSession(mine, 0, new Date(NOW.getTime() + 24 * HOUR));
			const [biscuit] = await ownerDogs(mine);
			await prisma.dog.update({ where: { id: biscuit.id }, data: { removedAt: new Date() } });
			await prisma.dog.create({
				data: {
					demoSessionId: mine.demoSessionId,
					ownerUserId: mine.adminId,
					name: "Admin dog",
					breed: "x",
					ageYears: 1,
					avatar: 0,
				},
			});
			const options = await listBookingDogOptions(session.id);
			expect(options.map((o) => o.name)).toEqual(["Juniper"]);
		});

		it("marks a dog booked by another booking of the same owner as already booked", async () => {
			const session = await freshSession(mine, 0, new Date(NOW.getTime() + 24 * HOUR));
			const [biscuit, juniper] = await ownerDogs(mine);
			await book(mine, session.id, [biscuit.id]);
			await book(mine, session.id, [juniper.id]);
			expect((await listBookingDogOptions(session.id)).every((o) => o.alreadyBooked)).toBe(true);
		});
	});

	describe("listAlternativeSessions", () => {
		it("returns up to 3 other sessions of the same class with spots in the next 7 days, soonest first", async () => {
			const base = await prisma.classSession.findFirstOrThrow({
				where: { demoSessionId: mine.demoSessionId, startsAt: { gt: NOW } },
				orderBy: { startsAt: "asc" },
			});
			// Four more sessions of the same class in the window, with spots.
			const sameClass = await prisma.classSession.findMany({
				where: { demoSessionId: mine.demoSessionId, classTypeId: base.classTypeId, id: { not: base.id } },
				orderBy: { startsAt: "asc" },
			});
			for (const [i, s] of sameClass.slice(0, 5).entries()) {
				await prisma.booking.deleteMany({ where: { classSessionId: s.id } });
				const startsAt = new Date(NOW.getTime() + (i + 1) * 24 * HOUR);
				await prisma.classSession.update({
					where: { id: s.id },
					data: { startsAt, endsAt: new Date(startsAt.getTime() + HOUR), capacity: 4 },
				});
			}
			const result = await listAlternativeSessions({ id: base.id, classTypeId: base.classTypeId }, NOW);
			expect(result).toHaveLength(3);
			expect(result.map((r) => r.startsAt.getTime())).toEqual([...result.map((r) => r.startsAt.getTime())].sort((a, b) => a - b));
			expect(result.map((r) => r.id)).not.toContain(base.id);
		});

		it("skips full sessions, other classes, sessions that started and sessions past the seven days", async () => {
			const all = await prisma.classSession.findMany({
				where: { demoSessionId: mine.demoSessionId, startsAt: { gt: NOW } },
				orderBy: { startsAt: "asc" },
			});
			const base = all[0];
			const same = all.filter((s) => s.classTypeId === base.classTypeId && s.id !== base.id).slice(0, 4);
			const place = async (id: string, startsAt: Date, capacity: number) => {
				await prisma.booking.deleteMany({ where: { classSessionId: id } });
				await prisma.classSession.update({
					where: { id },
					data: { startsAt, endsAt: new Date(startsAt.getTime() + HOUR), capacity },
				});
			};
			await place(same[0].id, new Date(NOW.getTime() + 24 * HOUR), 0); // full
			await place(same[1].id, new Date(NOW.getTime() - HOUR), 4); // started
			await place(same[2].id, new Date(NOW.getTime() + 9 * 24 * HOUR), 4); // beyond the week
			await place(same[3].id, new Date(NOW.getTime() + 48 * HOUR), 4); // the only valid one
			const other = all.find((s) => s.classTypeId !== base.classTypeId)!;
			await place(other.id, new Date(NOW.getTime() + 30 * HOUR), 4); // other class
			const result = await listAlternativeSessions({ id: base.id, classTypeId: base.classTypeId }, NOW);
			expect(result.map((r) => r.id)).toEqual([same[3].id]);
		});

		it("returns nothing when there are none, and never another demo's sessions", async () => {
			const base = await prisma.classSession.findFirstOrThrow({ where: { demoSessionId: mine.demoSessionId } });
			await prisma.booking.deleteMany({ where: { demoSessionId: mine.demoSessionId } });
			await prisma.classSession.deleteMany({ where: { demoSessionId: mine.demoSessionId, id: { not: base.id } } });
			expect(await listAlternativeSessions({ id: base.id, classTypeId: base.classTypeId }, NOW)).toEqual([]);
		});
	});

	describe("listOwnerBookings", () => {
		it("splits upcoming (soonest first) from past (most recent first) and gives each booking its dogs", async () => {
			const [biscuit, juniper] = await ownerDogs(mine);
			// Odd minute offsets, so a moved session never lands on a real session of the same slot.
			const times = [3 * 24, 24, -24, -48].map((h, i) => new Date(NOW.getTime() + h * HOUR + (i + 1) * 13 * 60_000));
			const sessions = [];
			for (const [i, startsAt] of times.entries()) sessions.push(await freshSession(mine, i, startsAt));
			await book(mine, sessions[0].id, [biscuit.id]);
			await book(mine, sessions[1].id, [biscuit.id, juniper.id]);
			await book(mine, sessions[2].id, [juniper.id]);
			await book(mine, sessions[3].id, [biscuit.id]);
			const { upcoming, past } = await listOwnerBookings(NOW);
			expect(upcoming.map((b) => b.startsAt.getTime())).toEqual([times[1].getTime(), times[0].getTime()]);
			expect(upcoming[0].dogs.map((d) => d.name)).toEqual(["Biscuit", "Juniper"]);
			expect(past.map((b) => b.startsAt.getTime())).toEqual([times[2].getTime(), times[3].getTime()]);
			expect(upcoming[0]).toMatchObject({
				className: expect.any(String),
				instructorName: expect.any(String),
				ownerAttends: expect.any(Boolean),
			});
		});

		it("treats a session starting exactly now as past", async () => {
			const [biscuit] = await ownerDogs(mine);
			const session = await freshSession(mine, 0, NOW);
			await book(mine, session.id, [biscuit.id]);
			const { upcoming, past } = await listOwnerBookings(NOW);
			expect(upcoming).toHaveLength(0);
			expect(past).toHaveLength(1);
		});

		it("keeps a removed dog's name and avatar on a past booking", async () => {
			const [biscuit] = await ownerDogs(mine);
			const session = await freshSession(mine, 0, new Date(NOW.getTime() - 24 * HOUR));
			await book(mine, session.id, [biscuit.id]);
			await prisma.dog.update({ where: { id: biscuit.id }, data: { removedAt: new Date() } });
			const { past } = await listOwnerBookings(NOW);
			expect(past[0].dogs).toEqual([{ id: biscuit.id, name: "Biscuit", avatar: biscuit.avatar }]);
		});

		it("never includes regulars' bookings, another owner's or another demo's", async () => {
			const [biscuit] = await ownerDogs(mine);
			expect((await listOwnerBookings(NOW)).upcoming).toHaveLength(0);
			const session = await freshSession(mine, 0, new Date(NOW.getTime() + 24 * HOUR));
			await book(mine, session.id, [biscuit.id]);
			const theirSession = await freshSession(theirs, 0, new Date(NOW.getTime() + 24 * HOUR));
			const [theirBiscuit] = await ownerDogs(theirs);
			await book(theirs, theirSession.id, [theirBiscuit.id]);
			const adminDog = await prisma.dog.create({
				data: { demoSessionId: mine.demoSessionId, ownerUserId: mine.adminId, name: "A", breed: "x", ageYears: 1, avatar: 0 },
			});
			await book(mine, session.id, [adminDog.id], mine.adminId);
			const { upcoming, past } = await listOwnerBookings(NOW);
			expect(upcoming).toHaveLength(1);
			expect(past).toHaveLength(0);
			expect(upcoming[0].dogs.map((d) => d.name)).toEqual(["Biscuit"]);
		});
	});
});
