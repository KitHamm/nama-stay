import { beforeEach, describe, expect, it, vi } from "vitest";

const { getSignedInUser } = vi.hoisted(() => ({ getSignedInUser: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/dal", () => ({ getSignedInUser }));

const { prisma } = await import("@/lib/prisma");
const { createDemoSession } = await import("@/lib/demo/create-demo-session");
const cloneTemplate = await import("@/lib/studio/clone-template");
const { listUpcomingSessions } = await import("@/lib/dal/studio");
const { STUDIO_TEMPLATE } = await import("@/lib/studio/template");
const { resetDatabase } = await import("../../../utils/db");

const NOW = new Date("2026-12-19T12:00:00Z");

async function create(ipHash = "ip-1") {
	const result = await createDemoSession(ipHash, NOW);
	if (result.status !== "created") throw new Error("expected created");
	return result.demoSessionId;
}

describe("regulars and the fill plan in a new demo", () => {
	beforeEach(async () => {
		vi.clearAllMocks();
		await resetDatabase();
	});

	it("creates the template's regulars' dogs with an owner name and no login", async () => {
		const demoSessionId = await create();
		const regulars = await prisma.dog.findMany({ where: { demoSessionId, ownerUserId: null }, orderBy: { createdAt: "asc" } });
		expect(regulars).toHaveLength(STUDIO_TEMPLATE.regulars.length);
		expect(regulars).toHaveLength(12);
		expect(regulars.map((d) => [d.ownerName, d.name, d.breed, d.ageYears, d.notes, d.avatar])).toEqual(
			STUDIO_TEMPLATE.regulars.map((r) => [r.ownerName, r.dog.name, r.dog.breed, r.dog.ageYears, r.dog.notes, r.dog.avatar]),
		);
		for (const dog of regulars) expect(dog.removedAt).toBeNull();
	});

	it("books each session's dogs to capacity minus its slot's or special's target spots left", async () => {
		const demoSessionId = await create();
		const sessions = await prisma.classSession.findMany({
			where: { demoSessionId },
			select: {
				capacity: true,
				templateSlug: true,
				weeklySlot: { select: { slug: true } },
				_count: { select: { bookingDogs: true } },
			},
		});
		const entries = [...STUDIO_TEMPLATE.weeklySlots, ...STUDIO_TEMPLATE.specials];
		expect(sessions.filter((s) => s.templateSlug !== null)).toHaveLength(STUDIO_TEMPLATE.specials.length);
		for (const session of sessions) {
			const slug = session.weeklySlot?.slug ?? session.templateSlug;
			const entry = entries.find((e) => e.slug === slug)!;
			expect(session.capacity - session._count.bookingDogs).toBe(entry.targetSpotsLeft);
		}
	});

	it("fills the seeded special with 5 regulars, leaving 3 of its 8 spots", async () => {
		const demoSessionId = await create();
		const special = await prisma.classSession.findFirstOrThrow({
			where: { demoSessionId, templateSlug: "long-lie-down" },
			select: { capacity: true, bookingDogs: { select: { dog: { select: { ownerName: true, ownerUserId: true } } } } },
		});
		expect(special.capacity).toBe(8);
		expect(special.bookingDogs).toHaveLength(5);
		for (const row of special.bookingDogs) {
			expect(row.dog.ownerUserId).toBeNull();
			expect(row.dog.ownerName).not.toBeNull();
		}
	});

	it("makes the headline sessions: Tue Senior and Wed Calm full, Thu Puppy 1 left, Fri Doga 2 left", async () => {
		const demoSessionId = await create();
		const left = async (slug: string) => {
			const sessions = await prisma.classSession.findMany({
				where: { demoSessionId, weeklySlot: { slug } },
				select: { capacity: true, _count: { select: { bookingDogs: true } } },
			});
			expect(sessions.length).toBeGreaterThan(0);
			return new Set(sessions.map((s) => s.capacity - s._count.bookingDogs));
		};
		expect(await left("tue-senior")).toEqual(new Set([0]));
		expect(await left("wed-anxious")).toEqual(new Set([0]));
		expect(await left("thu-puppy")).toEqual(new Set([1]));
		expect(await left("fri-doga")).toEqual(new Set([2]));
	});

	it("gives every regular booking no owner login, the demo's id and its own dog row, with no dog twice in a session", async () => {
		const demoSessionId = await create();
		const bookings = await prisma.booking.findMany({ where: { demoSessionId }, include: { dogs: true } });
		expect(bookings.length).toBeGreaterThan(0);
		for (const booking of bookings) {
			expect(booking.ownerUserId).toBeNull();
			expect(booking.dogs).toHaveLength(1);
			expect(booking.dogs[0].classSessionId).toBe(booking.classSessionId);
			expect(booking.dogs[0].demoSessionId).toBe(demoSessionId);
		}
		const dogCount = await prisma.bookingDog.count({ where: { demoSessionId } });
		const unique = await prisma.bookingDog.groupBy({ by: ["classSessionId", "dogId"], where: { demoSessionId } });
		expect(unique).toHaveLength(dogCount);
	});

	it("books only regulars, never the owner's starter dogs", async () => {
		const demoSessionId = await create();
		const owner = await prisma.user.findFirstOrThrow({ where: { demoSessionId, role: "OWNER" } });
		expect(await prisma.booking.count({ where: { ownerUserId: owner.id } })).toBe(0);
		expect(await prisma.bookingDog.count({ where: { dog: { ownerUserId: owner.id } } })).toBe(0);
	});

	it("keeps each demo's bookings in that demo", async () => {
		const a = await create("ip-1");
		const b = await create("ip-2");
		const crossed = await prisma.bookingDog.count({
			where: { demoSessionId: a, OR: [{ dog: { demoSessionId: b } }, { classSession: { demoSessionId: b } }] },
		});
		expect(crossed).toBe(0);
		expect(await prisma.booking.count({ where: { demoSessionId: a } })).toBe(
			await prisma.booking.count({ where: { demoSessionId: b } }),
		);
	});

	it("rolls the whole demo back when the regulars step fails", async () => {
		const spy = vi.spyOn(cloneTemplate, "createRegularsAndBookings").mockRejectedValueOnce(new Error("db down"));
		try {
			await expect(createDemoSession("ip-fail", NOW)).rejects.toThrow("db down");
		} finally {
			spy.mockRestore();
		}
		for (const count of [
			prisma.demoSession.count(),
			prisma.user.count(),
			prisma.dog.count(),
			prisma.classSession.count(),
			prisma.booking.count(),
			prisma.bookingDog.count(),
		]) {
			expect(await count).toBe(0);
		}
	});

	it("deleting a demo session deletes its bookings and leaves another demo's alone", async () => {
		const a = await create("ip-1");
		const b = await create("ip-2");
		const before = await prisma.bookingDog.count({ where: { demoSessionId: b } });
		await prisma.demoSession.delete({ where: { id: a } });
		expect(await prisma.booking.count({ where: { demoSessionId: a } })).toBe(0);
		expect(await prisma.bookingDog.count({ where: { demoSessionId: a } })).toBe(0);
		expect(await prisma.bookingDog.count({ where: { demoSessionId: b } })).toBe(before);
	});

	it("refuses a dog booked twice into one session", async () => {
		const demoSessionId = await create();
		const row = await prisma.bookingDog.findFirstOrThrow({ where: { demoSessionId } });
		const second = await prisma.booking.create({
			data: { demoSessionId, classSessionId: row.classSessionId },
		});
		await expect(
			prisma.bookingDog.create({
				data: { demoSessionId, bookingId: second.id, classSessionId: row.classSessionId, dogId: row.dogId },
			}),
		).rejects.toThrow();
	});

	it("shows signed-out visitors the same spots left as a fresh demo, without a database read", async () => {
		const demoSessionId = await create();
		getSignedInUser.mockResolvedValue({ id: "u", role: "OWNER", demoSessionId });
		const signedIn = await listUpcomingSessions(NOW);
		getSignedInUser.mockResolvedValue(null);
		const findMany = vi.spyOn(prisma.classSession, "findMany");
		const signedOut = await listUpcomingSessions(NOW);
		expect(findMany).not.toHaveBeenCalled();
		findMany.mockRestore();
		const key = (s: (typeof signedIn)[number]) => `${s.startsAt.toISOString()}|${s.slotSlug ?? s.special?.templateSlug}`;
		const byKey = (list: typeof signedIn) => new Map(list.map((s) => [key(s), s.capacity - s.bookedDogs]));
		expect(signedOut).toHaveLength(signedIn.length);
		expect(byKey(signedOut)).toEqual(byKey(signedIn));
		// Every signed-out session has a way to be linked: its slot, or the template special it is.
		expect(signedOut.every((s) => Boolean(s.slotSlug ?? s.special?.templateSlug))).toBe(true);
		const special = signedOut.filter((s) => s.special);
		expect(special).toHaveLength(1);
		expect(special[0].capacity - special[0].bookedDogs).toBe(3);
	});
});
