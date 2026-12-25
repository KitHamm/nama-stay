import { beforeEach, describe, expect, it, vi } from "vitest";

const { getSignedInUser } = vi.hoisted(() => ({ getSignedInUser: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/dal", () => ({ getSignedInUser }));

const { prisma } = await import("@/lib/prisma");
const { createDemoSession } = await import("@/lib/demo/create-demo-session");
const { listClassTypes, listInstructors, listUpcomingSessions } = await import("@/lib/dal/studio");
const { STUDIO_TEMPLATE } = await import("@/lib/studio/template");
const { resetDatabase } = await import("../../../utils/db");

const NOW = new Date("2026-06-03T12:00:00Z");

async function create(ipHash: string) {
	const result = await createDemoSession(ipHash, NOW);
	if (result.status !== "created") throw new Error("expected created");
	return result.demoSessionId;
}

function signInAs(role: "OWNER" | "ADMIN", demoSessionId: string) {
	getSignedInUser.mockResolvedValue({ id: "u", role, demoSessionId });
}

describe("studio DAL against the database", () => {
	beforeEach(async () => {
		vi.clearAllMocks();
		await resetDatabase();
	});

	it.each(["OWNER", "ADMIN"] as const)("returns a signed-in %s their own template-shaped class types and instructors", async (role) => {
		const id = await create("ip-1");
		signInAs(role, id);
		expect(await listClassTypes()).toEqual(STUDIO_TEMPLATE.classTypes);
		expect(await listInstructors()).toEqual(STUDIO_TEMPLATE.instructors);
	});

	it("never returns another demo session's rows", async () => {
		const a = await create("ip-1");
		const b = await create("ip-2");
		await prisma.classType.updateMany({ where: { demoSessionId: b, slug: "puppy-flow" }, data: { name: "Other studio" } });
		await prisma.booking.deleteMany({ where: { demoSessionId: b } });
		await prisma.classSession.deleteMany({ where: { demoSessionId: b } });
		signInAs("OWNER", a);
		expect((await listClassTypes()).map((c) => c.name)).not.toContain("Other studio");
		const ids = (await listUpcomingSessions(NOW)).map((s) => s.id);
		const aIds = (await prisma.classSession.findMany({ where: { demoSessionId: a, startsAt: { gt: NOW } }, select: { id: true } })).map(
			(s) => s.id,
		);
		expect(ids.sort()).toEqual(aIds.sort());
		signInAs("OWNER", b);
		expect(await listUpcomingSessions(NOW)).toEqual([]);
	});

	it("returns only sessions starting after now, in time order", async () => {
		const id = await create("ip-1");
		signInAs("OWNER", id);
		const later = new Date("2026-06-17T12:00:00Z");
		const sessions = await listUpcomingSessions(later);
		expect(sessions.length).toBeGreaterThan(0);
		expect(sessions.length).toBeLessThan(60);
		for (let i = 0; i < sessions.length; i++) {
			expect(sessions[i].startsAt.getTime()).toBeGreaterThan(later.getTime());
			if (i > 0) expect(sessions[i].startsAt.getTime()).toBeGreaterThanOrEqual(sessions[i - 1].startsAt.getTime());
		}
	});

	it("gives signed-out visitors a view matching a fresh clone's sessions in shape, times, capacities, class types and instructors", async () => {
		const id = await create("ip-1");
		signInAs("OWNER", id);
		const signedIn = await listUpcomingSessions(NOW);
		getSignedInUser.mockResolvedValue(null);
		const signedOut = await listUpcomingSessions(NOW);
		const strip = (list: typeof signedIn) => list.map((s) => ({ ...s, id: "" }));
		expect(signedOut).toHaveLength(61);
		expect(signedIn).toHaveLength(61);
		expect(Object.keys(signedOut[0]).sort()).toEqual(Object.keys(signedIn[0]).sort());
		// Sessions that start at the same moment may differ in order between the two views, so compare as sets.
		const sortKey = (s: { startsAt: Date; classType: { slug: string } }) => `${s.startsAt.toISOString()}|${s.classType.slug}`;
		expect(strip(signedOut).sort((x, y) => sortKey(x).localeCompare(sortKey(y)))).toEqual(
			strip(signedIn).sort((x, y) => sortKey(x).localeCompare(sortKey(y))),
		);
	});
});
