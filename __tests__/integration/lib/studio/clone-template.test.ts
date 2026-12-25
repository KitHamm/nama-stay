import { beforeEach, describe, expect, it, vi } from "vitest";

const { failure } = vi.hoisted(() => ({ failure: { next: false } }));
vi.mock("@/lib/studio/clone-template", async (importOriginal) => {
	const actual = await importOriginal<typeof import("@/lib/studio/clone-template")>();
	return {
		...actual,
		cloneStudioTemplate: async (...args: Parameters<typeof actual.cloneStudioTemplate>) => {
			await actual.cloneStudioTemplate(...args);
			if (failure.next) throw new Error("clone failed");
		},
	};
});

const { prisma } = await import("@/lib/prisma");
const { createDemoSession, MAX_LIVE_DEMO_SESSIONS } = await import("@/lib/demo/create-demo-session");
const { resolveTemplateSlots } = await import("@/lib/studio/template");
const { generateOccurrences, generatePastWeekOccurrences } = await import("@/lib/studio/generate-sessions");
const { createDemoSession: makeDemoSession, resetDatabase } = await import("../../../utils/db");

async function create(ipHash: string, now: Date) {
	const result = await createDemoSession(ipHash, now);
	if (result.status !== "created") throw new Error(`expected created, got ${result.status}`);
	return result.demoSessionId;
}

async function studioRowCount(demoSessionId?: string) {
	const where = demoSessionId ? { demoSessionId } : {};
	const counts = await Promise.all([
		prisma.classType.count({ where }),
		prisma.instructor.count({ where }),
		prisma.weeklySlot.count({ where }),
		prisma.classSession.count({ where }),
	]);
	return counts.reduce((a, b) => a + b, 0);
}

const NOW = new Date("2026-06-03T12:00:00Z");

describe("cloning the studio template at demo creation", () => {
	beforeEach(async () => {
		failure.next = false;
		await resetDatabase();
	});

	it("creates 4 class types, 4 instructors, 15 slots and 76 sessions (15 past, 60 weekly upcoming and 1 special)", async () => {
		const id = await create("ip-1", NOW);
		expect(await prisma.classType.count({ where: { demoSessionId: id } })).toBe(4);
		expect(await prisma.instructor.count({ where: { demoSessionId: id } })).toBe(4);
		expect(await prisma.weeklySlot.count({ where: { demoSessionId: id } })).toBe(15);
		expect(await prisma.classSession.count({ where: { demoSessionId: id } })).toBe(76);
		expect(await prisma.classSession.count({ where: { demoSessionId: id, startsAt: { gt: NOW } } })).toBe(61);
		expect(await prisma.classSession.count({ where: { demoSessionId: id, weeklySlotId: null } })).toBe(1);
		expect(await prisma.classSession.count({ where: { demoSessionId: id, startsAt: { lte: NOW } } })).toBe(15);
	});

	it("gives each session the template's times, capacity, class type, instructor and slot", async () => {
		const id = await create("ip-1", NOW);
		const sessions = await prisma.classSession.findMany({
			where: { demoSessionId: id, weeklySlotId: { not: null } },
			include: { classType: true, instructor: true, weeklySlot: true },
			orderBy: [{ startsAt: "asc" }, { id: "asc" }],
		});
		const expected = [...generatePastWeekOccurrences(resolveTemplateSlots(), NOW), ...generateOccurrences(resolveTemplateSlots(), NOW)];
		expect(sessions).toHaveLength(expected.length);
		const key = (startsAt: Date, slug: string) => `${startsAt.toISOString()}|${slug}`;
		const bySlotStart = new Map(sessions.map((s) => [key(s.startsAt, s.weeklySlot!.slug), s]));
		for (const { slot, startsAt, endsAt } of expected) {
			const row = bySlotStart.get(key(startsAt, slot.slug));
			expect(row).toBeDefined();
			expect(row?.endsAt.toISOString()).toBe(endsAt.toISOString());
			expect(row?.capacity).toBe(slot.classType.capacity);
			expect(row?.classType.slug).toBe(slot.classType.slug);
			expect(row?.instructor.slug).toBe(slot.instructor.slug);
			expect(row?.demoSessionId).toBe(id);
		}
	});

	it("has the right London times for a window crossing the spring clock change", async () => {
		const id = await create("ip-1", new Date("2026-03-20T12:00:00Z"));
		const mondays = await prisma.classSession.findMany({
			where: { demoSessionId: id, weeklySlot: { slug: "mon-puppy" } },
			orderBy: { startsAt: "asc" },
		});
		// Monday 09:30 London: 09:30 UTC before 29 March (GMT), 08:30 UTC after (BST).
		expect(mondays.map((s) => s.startsAt.toISOString())).toEqual([
			"2026-03-16T09:30:00.000Z",
			"2026-03-23T09:30:00.000Z",
			"2026-03-30T08:30:00.000Z",
			"2026-04-06T08:30:00.000Z",
			"2026-04-13T08:30:00.000Z",
		]);
	});

	it("has the right London times for a window crossing the autumn clock change", async () => {
		const id = await create("ip-1", new Date("2026-10-15T12:00:00Z"));
		const mondays = await prisma.classSession.findMany({
			where: { demoSessionId: id, weeklySlot: { slug: "mon-puppy" } },
			orderBy: { startsAt: "asc" },
		});
		expect(mondays.map((s) => s.startsAt.toISOString())).toEqual([
			"2026-10-12T08:30:00.000Z",
			"2026-10-19T08:30:00.000Z",
			"2026-10-26T09:30:00.000Z",
			"2026-11-02T09:30:00.000Z",
			"2026-11-09T09:30:00.000Z",
		]);
	});

	it("allows at most one session per slot per start time", async () => {
		const id = await create("ip-1", NOW);
		const existing = await prisma.classSession.findFirstOrThrow({ where: { demoSessionId: id, weeklySlotId: { not: null } } });
		await expect(
			prisma.classSession.create({
				data: {
					demoSessionId: id,
					weeklySlotId: existing.weeklySlotId,
					classTypeId: existing.classTypeId,
					instructorId: existing.instructorId,
					startsAt: existing.startsAt,
					endsAt: existing.endsAt,
					capacity: existing.capacity,
				},
			}),
		).rejects.toThrow();
	});

	it("creates no studio rows when the hourly limit or the live cap refuses", async () => {
		for (let i = 0; i < 5; i++) await create("ip-1", new Date(NOW.getTime() - (50 - i) * 60_000));
		const before = await studioRowCount();
		expect((await createDemoSession("ip-1", NOW)).status).toBe("rate-limited");
		expect(await studioRowCount()).toBe(before);

		await resetDatabase();
		for (let i = 0; i < MAX_LIVE_DEMO_SESSIONS; i++) await makeDemoSession({ ipHash: `cap-${i}`, createdAt: NOW });
		expect((await createDemoSession("ip-new", NOW)).status).toBe("full");
		expect(await studioRowCount()).toBe(0);
	});

	it("leaves no demo session, logins or studio rows when cloning fails", async () => {
		failure.next = true;
		await expect(createDemoSession("ip-1", NOW)).rejects.toThrow("clone failed");
		expect(await prisma.demoSession.count()).toBe(0);
		expect(await prisma.user.count()).toBe(0);
		expect(await studioRowCount()).toBe(0);
	});

	it("keeps two demo sessions' studios independent", async () => {
		const a = await create("ip-1", NOW);
		const b = await create("ip-2", NOW);
		expect(await studioRowCount()).toBe(2 * 99);
		await prisma.classType.updateMany({ where: { demoSessionId: a, slug: "puppy-flow" }, data: { name: "Changed" } });
		await prisma.classSession.updateMany({ where: { demoSessionId: a }, data: { capacity: 1 } });
		const bType = await prisma.classType.findUniqueOrThrow({ where: { demoSessionId_slug: { demoSessionId: b, slug: "puppy-flow" } } });
		expect(bType.name).toBe("Puppy Flow");
		expect(await prisma.classSession.count({ where: { demoSessionId: b, capacity: 1 } })).toBe(0);
	});

	it("removes all of a demo session's studio rows when it is deleted, and none of another's", async () => {
		const a = await create("ip-1", NOW);
		const b = await create("ip-2", NOW);
		await prisma.demoSession.delete({ where: { id: a } });
		expect(await studioRowCount(a)).toBe(0);
		expect(await studioRowCount(b)).toBe(99);
	});

	it("refuses to delete a class type or instructor that slots or sessions still use", async () => {
		const id = await create("ip-1", NOW);
		const classType = await prisma.classType.findFirstOrThrow({ where: { demoSessionId: id } });
		const instructor = await prisma.instructor.findFirstOrThrow({ where: { demoSessionId: id } });
		await expect(prisma.classType.delete({ where: { id: classType.id } })).rejects.toThrow();
		await expect(prisma.instructor.delete({ where: { id: instructor.id } })).rejects.toThrow();
		expect(await prisma.classType.count({ where: { demoSessionId: id } })).toBe(4);
	});

	it("keeps slugs unique per demo session", async () => {
		const id = await create("ip-1", NOW);
		await expect(
			prisma.instructor.create({
				data: {
					demoSessionId: id,
					slug: "imogen-aldous",
					name: "X",
					role: "X",
					bio: "X",
					imagePath: "/x",
					imageAlt: "x",
					position: 9,
				},
			}),
		).rejects.toThrow();
	});

	it("still creates only one demo session each for concurrent creations", async () => {
		const results = await Promise.all(Array.from({ length: 4 }, (_, i) => createDemoSession(`ip-${i}`, NOW)));
		expect(results.every((r) => r.status === "created")).toBe(true);
		expect(await studioRowCount()).toBe(4 * 99);
	});
});
