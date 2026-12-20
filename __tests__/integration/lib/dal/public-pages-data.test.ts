import { beforeEach, describe, expect, it, vi } from "vitest";

const { getSignedInUser } = vi.hoisted(() => ({ getSignedInUser: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/dal", () => ({ getSignedInUser }));

const { prisma } = await import("@/lib/prisma");
const { createDemoSession } = await import("@/lib/demo/create-demo-session");
const { listClassTypes, listInstructors } = await import("@/lib/dal/studio");
const { STUDIO_TEMPLATE } = await import("@/lib/studio/template");
const { resetDatabase } = await import("../../../utils/db");

const NOW = new Date("2026-06-03T12:00:00Z");

async function create(ipHash: string) {
	const result = await createDemoSession(ipHash, NOW);
	if (result.status !== "created") throw new Error("expected created");
	return result.demoSessionId;
}

// What Home and Classes call: an admin's edit in one demo session shows for that session only.
describe("public pages data (class types and instructors)", () => {
	beforeEach(async () => {
		vi.clearAllMocks();
		await resetDatabase();
	});

	it("shows a renamed class type to that session's owner and admin, not to another demo or the signed-out view", async () => {
		const a = await create("ip-1");
		const b = await create("ip-2");
		await prisma.classType.updateMany({ where: { demoSessionId: a, slug: "puppy-flow" }, data: { name: "Renamed in A" } });

		for (const role of ["OWNER", "ADMIN"] as const) {
			getSignedInUser.mockResolvedValue({ id: "u", role, demoSessionId: a });
			expect((await listClassTypes()).find((c) => c.slug === "puppy-flow")?.name).toBe("Renamed in A");
		}

		getSignedInUser.mockResolvedValue({ id: "u", role: "OWNER", demoSessionId: b });
		const forB = await listClassTypes();
		expect(forB.map((c) => c.name)).not.toContain("Renamed in A");
		expect(forB.find((c) => c.slug === "puppy-flow")?.name).toBe(STUDIO_TEMPLATE.classTypes.find((c) => c.slug === "puppy-flow")?.name);

		getSignedInUser.mockResolvedValue(null);
		expect((await listClassTypes()).map((c) => c.name)).not.toContain("Renamed in A");
	});

	it("shows a renamed instructor to that session only", async () => {
		const a = await create("ip-1");
		const b = await create("ip-2");
		const slug = STUDIO_TEMPLATE.instructors[0].slug;
		await prisma.instructor.updateMany({ where: { demoSessionId: a, slug }, data: { name: "Renamed Instructor" } });
		getSignedInUser.mockResolvedValue({ id: "u", role: "ADMIN", demoSessionId: a });
		expect((await listInstructors()).map((i) => i.name)).toContain("Renamed Instructor");
		getSignedInUser.mockResolvedValue({ id: "u", role: "ADMIN", demoSessionId: b });
		expect((await listInstructors()).map((i) => i.name)).not.toContain("Renamed Instructor");
		getSignedInUser.mockResolvedValue(null);
		expect((await listInstructors()).map((i) => i.name)).not.toContain("Renamed Instructor");
	});
});
