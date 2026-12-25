import { beforeEach, describe, expect, it, vi } from "vitest";

const { failure } = vi.hoisted(() => ({ failure: { next: false } }));
vi.mock("@/lib/studio/clone-template", async (importOriginal) => {
	const actual = await importOriginal<typeof import("@/lib/studio/clone-template")>();
	return {
		...actual,
		markPastWeekAttendance: async (...args: Parameters<typeof actual.markPastWeekAttendance>) => {
			await actual.markPastWeekAttendance(...args);
			if (failure.next) throw new Error("attendance failed");
		},
	};
});

const { prisma } = await import("@/lib/prisma");
const { createDemoSession } = await import("@/lib/demo/create-demo-session");
const { STUDIO_TEMPLATE } = await import("@/lib/studio/template");
const { resetDatabase } = await import("../../../utils/db");

const NOW = new Date("2026-06-03T12:00:00Z");

async function create(ipHash: string, now = NOW) {
	const result = await createDemoSession(ipHash, now);
	if (result.status !== "created") throw new Error("expected created");
	return result.demoSessionId;
}

describe("the past week seeded at demo creation", () => {
	beforeEach(async () => {
		failure.next = false;
		await resetDatabase();
	});

	it("makes 15 extra sessions, one per slot, all started and within the seven days before creation", async () => {
		const id = await create("ip-1");
		const past = await prisma.classSession.findMany({ where: { demoSessionId: id, startsAt: { lte: NOW } } });
		expect(past).toHaveLength(15);
		expect(new Set(past.map((s) => s.weeklySlotId)).size).toBe(15);
		const weekAgo = new Date(NOW.getTime() - 7 * 24 * 3_600_000 - 3_600_000);
		for (const s of past) {
			expect(s.startsAt.getTime()).toBeGreaterThan(weekAgo.getTime());
			expect(s.capacity).toBeGreaterThan(0);
		}
		expect(await prisma.classSession.count({ where: { demoSessionId: id, startsAt: { gt: NOW } } })).toBe(61);
	});

	it("fills past sessions with regulars and no one else's dogs", async () => {
		const id = await create("ip-1");
		const bookings = await prisma.booking.findMany({
			where: { demoSessionId: id, classSession: { startsAt: { lte: NOW } } },
			include: { dogs: { include: { dog: true } } },
		});
		expect(bookings.length).toBeGreaterThan(0);
		for (const b of bookings) {
			expect(b.ownerUserId).toBeNull();
			for (const d of b.dogs) expect(d.dog.ownerName).not.toBeNull();
		}
		const dogs = await prisma.bookingDog.count({ where: { demoSessionId: id, classSession: { startsAt: { lte: NOW } } } });
		expect(dogs).toBeGreaterThanOrEqual(40);
		expect(dogs).toBeLessThanOrEqual(70);
	});

	it("marks every past dog present except the template's four absences, with a marked time", async () => {
		const id = await create("ip-1");
		const rows = await prisma.bookingDog.findMany({
			where: { demoSessionId: id, classSession: { startsAt: { lte: NOW } } },
			include: { dog: true, classSession: { include: { weeklySlot: true } } },
		});
		expect(STUDIO_TEMPLATE.pastWeekAbsences).toHaveLength(4);
		const absent = rows.filter((r) => r.attendance === "ABSENT");
		expect(absent).toHaveLength(4);
		expect(absent.map((r) => `${r.classSession.weeklySlot!.slug}|${r.dog.ownerName}`).sort()).toEqual(
			STUDIO_TEMPLATE.pastWeekAbsences.map((a) => `${a.slotSlug}|${a.ownerName}`).sort(),
		);
		expect(rows.filter((r) => r.attendance === "PRESENT")).toHaveLength(rows.length - 4);
		expect(rows.every((r) => r.attendanceMarkedAt !== null)).toBe(true);
	});

	it("leaves upcoming bookings unmarked", async () => {
		const id = await create("ip-1");
		const upcoming = await prisma.bookingDog.findMany({ where: { demoSessionId: id, classSession: { startsAt: { gt: NOW } } } });
		expect(upcoming.length).toBeGreaterThan(0);
		expect(upcoming.every((r) => r.attendance === null && r.attendanceMarkedAt === null)).toBe(true);
	});

	it("is the same for every demo (deterministic)", async () => {
		const a = await create("ip-1");
		const b = await create("ip-2");
		const shape = async (id: string) =>
			(
				await prisma.bookingDog.findMany({
					where: { demoSessionId: id, classSession: { startsAt: { lte: NOW } } },
					include: { dog: true, classSession: { include: { weeklySlot: true } } },
				})
			)
				.map((r) => `${r.classSession.weeklySlot!.slug}|${r.dog.name}|${r.attendance}`)
				.sort();
		expect(await shape(a)).toEqual(await shape(b));
	});

	it("keeps the owner's own pages to upcoming sessions and the owner has no past bookings", async () => {
		const id = await create("ip-1");
		const owner = await prisma.user.findFirstOrThrow({ where: { demoSessionId: id, role: "OWNER" } });
		expect(await prisma.booking.count({ where: { ownerUserId: owner.id } })).toBe(0);
	});

	it("is all in the creation transaction: a failure while marking attendance leaves nothing", async () => {
		failure.next = true;
		await expect(createDemoSession("ip-1", NOW)).rejects.toThrow("attendance failed");
		expect(await prisma.demoSession.count()).toBe(0);
		expect(await prisma.classSession.count()).toBe(0);
		expect(await prisma.bookingDog.count()).toBe(0);
	});

	it("deletes with the demo, attendance included", async () => {
		const id = await create("ip-1");
		await prisma.demoSession.delete({ where: { id } });
		expect(await prisma.bookingDog.count()).toBe(0);
		expect(await prisma.classSession.count()).toBe(0);
	});
});
