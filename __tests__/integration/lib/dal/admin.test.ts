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
const { findAdminSession, getAdminSessionRange, listAdminClassTypes, listAdminInstructors, listAdminSlots, listAdminWeekSessions } =
	await import("@/lib/dal/admin");
const { resetDatabase } = await import("../../../utils/db");
const { NOW, makeStudio, sessionFor, bookDogs } = await import("../../../utils/studio");
type Studio = Awaited<ReturnType<typeof makeStudio>>;

describe("admin DAL against the database", () => {
	let mine: Studio;
	let other: Studio;

	beforeEach(async () => {
		vi.clearAllMocks();
		await resetDatabase();
		mine = await makeStudio("ip-1");
		other = await makeStudio("ip-2");
		auth.mockResolvedValue(sessionFor(mine, "ADMIN"));
	});

	describe("refuses anyone but the demo's admin, before any query", () => {
		const reads: [string, () => Promise<unknown>][] = [
			["listAdminWeekSessions", () => listAdminWeekSessions(new Date(0), new Date(NOW.getTime() + 1e10))],
			["getAdminSessionRange", () => getAdminSessionRange()],
			["findAdminSession", () => findAdminSession("x")],
			["listAdminClassTypes", () => listAdminClassTypes()],
			["listAdminSlots", () => listAdminSlots()],
			["listAdminInstructors", () => listAdminInstructors()],
		];
		const who: [string, unknown][] = [
			["signed out", null],
			["an owner", { user: { id: "u", role: "OWNER", demoSessionId: "d" } }],
			["an expired demo", { demoExpired: true }],
		];
		for (const [name, read] of reads) {
			for (const [label, session] of who) {
				it(`${name} throws for ${label} without querying`, async () => {
					auth.mockResolvedValue(session);
					const spies = [prisma.classSession, prisma.classType, prisma.weeklySlot, prisma.instructor].flatMap((model) => [
						vi.spyOn(model, "findMany"),
						vi.spyOn(model, "findFirst"),
					]);
					await expect(read()).rejects.toThrow();
					for (const spy of spies) expect(spy).not.toHaveBeenCalled();
					vi.restoreAllMocks();
				});
			}
		}
	});

	it("lists only this demo's sessions in a window, in time order, with booked counts", async () => {
		const sessions = await listAdminWeekSessions(new Date("2026-06-01T00:00:00Z"), new Date("2026-06-08T00:00:00Z"));
		expect(sessions.length).toBeGreaterThan(0);
		const ids = (await prisma.classSession.findMany({ where: { demoSessionId: other.demoSessionId }, select: { id: true } })).map(
			(s) => s.id,
		);
		for (const s of sessions) expect(ids).not.toContain(s.id);
		for (let i = 1; i < sessions.length; i++)
			expect(sessions[i].startsAt.getTime()).toBeGreaterThanOrEqual(sessions[i - 1].startsAt.getTime());
		for (const s of sessions) {
			expect(s.bookedDogs).toBe(await prisma.bookingDog.count({ where: { classSessionId: s.id } }));
			expect(s.startsAt.getTime()).toBeGreaterThanOrEqual(new Date("2026-06-01T00:00:00Z").getTime());
			expect(s.startsAt.getTime()).toBeLessThan(new Date("2026-06-08T00:00:00Z").getTime());
		}
	});

	it("includes the start instant and excludes the end instant of the window", async () => {
		const session = await prisma.classSession.findFirstOrThrow({ where: { demoSessionId: mine.demoSessionId } });
		const one = new Date(1);
		expect(
			(await listAdminWeekSessions(session.startsAt, new Date(session.startsAt.getTime() + one.getTime()))).map((s) => s.id),
		).toContain(session.id);
		expect((await listAdminWeekSessions(new Date(session.startsAt.getTime() - 5), session.startsAt)).map((s) => s.id)).not.toContain(
			session.id,
		);
	});

	it("gives the first and last session start of this demo, or null when none", async () => {
		const range = await getAdminSessionRange();
		const all = await prisma.classSession.aggregate({
			where: { demoSessionId: mine.demoSessionId },
			_min: { startsAt: true },
			_max: { startsAt: true },
		});
		expect(range).toEqual({ first: all._min.startsAt, last: all._max.startsAt });
		await prisma.booking.deleteMany({ where: { demoSessionId: mine.demoSessionId } });
		await prisma.classSession.deleteMany({ where: { demoSessionId: mine.demoSessionId } });
		expect(await getAdminSessionRange()).toBeNull();
	});

	it("finds a session with its dogs, null for a made-up id or another demo's", async () => {
		const session = await prisma.classSession.findFirstOrThrow({ where: { demoSessionId: mine.demoSessionId, startsAt: { gt: NOW } } });
		await prisma.booking.deleteMany({ where: { classSessionId: session.id } });
		await bookDogs(mine, session.id, 2, "Zed");
		const found = await findAdminSession(session.id);
		expect(found?.attendees.map((a) => a.dogName).sort()).toEqual(["Zed Dog 0", "Zed Dog 1"]);
		expect(found?.attendees[0]).toMatchObject({ breed: "Mutt", notes: null, attendance: null });
		expect(found?.attendees[0].ownerName).toMatch(/^Zed Owner/);
		const theirs = await prisma.classSession.findFirstOrThrow({ where: { demoSessionId: other.demoSessionId } });
		expect(await findAdminSession(theirs.id)).toBeNull();
		expect(await findAdminSession("made-up")).toBeNull();
		expect(await findAdminSession("x".repeat(100))).toBeNull();
	});

	it("still lists a removed dog on a past booking", async () => {
		const row = await prisma.bookingDog.findFirstOrThrow({ where: { demoSessionId: mine.demoSessionId } });
		await prisma.dog.update({ where: { id: row.dogId }, data: { removedAt: new Date() } });
		const found = await findAdminSession(row.classSessionId);
		expect(found?.attendees.map((a) => a.id)).toContain(row.id);
	});

	it("lists live class types, slots and instructors of this demo only", async () => {
		const types = await listAdminClassTypes();
		expect(types).toHaveLength(4);
		await prisma.classType.update({ where: { id: types[0].id }, data: { archivedAt: new Date() } });
		expect(await listAdminClassTypes()).toHaveLength(3);
		const slots = await listAdminSlots();
		expect(slots).toHaveLength(15);
		expect(slots[0].weekday).toBe("MONDAY");
		await prisma.weeklySlot.update({ where: { id: slots[0].id }, data: { archivedAt: new Date() } });
		expect(await listAdminSlots()).toHaveLength(14);
		const instructors = await listAdminInstructors();
		expect(instructors).toHaveLength(4);
		const theirs = await prisma.instructor.findMany({ where: { demoSessionId: other.demoSessionId } });
		for (const i of instructors) expect(theirs.map((t) => t.id)).not.toContain(i.id);
	});
});
