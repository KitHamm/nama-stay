import { beforeEach, describe, expect, it, vi } from "vitest";

const { getSignedInUser, prismaMock } = vi.hoisted(() => ({
	getSignedInUser: vi.fn(),
	prismaMock: {
		classType: { findMany: vi.fn() },
		instructor: { findMany: vi.fn() },
		classSession: { findMany: vi.fn() },
	},
}));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/dal", () => ({ getSignedInUser }));
vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));

const { listClassTypes, listInstructors, listUpcomingSessions } = await import("@/lib/dal/studio");
const { STUDIO_TEMPLATE } = await import("@/lib/studio/template");

const user = { id: "u1", role: "OWNER", demoSessionId: "demo-1" };

describe("studio DAL, signed out", () => {
	beforeEach(() => {
		vi.clearAllMocks();
		getSignedInUser.mockResolvedValue(null);
	});

	it("returns the template class types and instructors in template order without touching the database", async () => {
		expect(await listClassTypes()).toEqual(STUDIO_TEMPLATE.classTypes);
		expect(await listInstructors()).toEqual(STUDIO_TEMPLATE.instructors);
		expect(prismaMock.classType.findMany).not.toHaveBeenCalled();
		expect(prismaMock.instructor.findMany).not.toHaveBeenCalled();
	});

	it("returns copies, so a caller can't change the template", async () => {
		const list = await listClassTypes();
		list[0].name = "Changed";
		expect(STUDIO_TEMPLATE.classTypes[0].name).toBe("Puppy Flow");
	});

	it("computes upcoming sessions from the template at full capacity, in time order, all after now", async () => {
		const now = new Date("2026-06-03T12:00:00Z");
		const sessions = await listUpcomingSessions(now);
		expect(prismaMock.classSession.findMany).not.toHaveBeenCalled();
		expect(sessions).toHaveLength(60);
		for (let i = 0; i < sessions.length; i++) {
			expect(sessions[i].startsAt.getTime()).toBeGreaterThan(now.getTime());
			if (i > 0) expect(sessions[i].startsAt.getTime()).toBeGreaterThanOrEqual(sessions[i - 1].startsAt.getTime());
			const classType = STUDIO_TEMPLATE.classTypes.find((c) => c.slug === sessions[i].classType.slug);
			expect(sessions[i].capacity).toBe(classType?.capacity);
			expect(sessions[i].endsAt.getTime() - sessions[i].startsAt.getTime()).toBe((classType?.durationMinutes ?? 0) * 60_000);
		}
		expect(new Set(sessions.map((s) => s.id)).size).toBe(60);
	});
});

describe("studio DAL, signed in", () => {
	beforeEach(() => {
		vi.clearAllMocks();
		getSignedInUser.mockResolvedValue(user);
	});

	it("filters class types and instructors by the session's demoSessionId, in position order", async () => {
		prismaMock.classType.findMany.mockResolvedValue([]);
		prismaMock.instructor.findMany.mockResolvedValue([]);
		await listClassTypes();
		await listInstructors();
		expect(prismaMock.classType.findMany).toHaveBeenCalledWith(
			expect.objectContaining({ where: { demoSessionId: "demo-1", archivedAt: null }, orderBy: { position: "asc" } }),
		);
		expect(prismaMock.instructor.findMany).toHaveBeenCalledWith(
			expect.objectContaining({ where: { demoSessionId: "demo-1" }, orderBy: { position: "asc" } }),
		);
	});

	it("queries upcoming sessions for the caller's demo session only, after now, in time order", async () => {
		prismaMock.classSession.findMany.mockResolvedValue([]);
		const now = new Date("2026-06-03T12:00:00Z");
		await listUpcomingSessions(now);
		const args = prismaMock.classSession.findMany.mock.calls[0][0];
		expect(args.where).toEqual({ demoSessionId: "demo-1", startsAt: { gt: now } });
		expect(args.orderBy[0]).toEqual({ startsAt: "asc" });
	});
});
