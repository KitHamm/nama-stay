import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@kithamm/logger", () => ({ createLogger: () => ({ info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() }) }));

const { prisma } = await import("@/lib/prisma");
const route = await import("@/app/api/maintenance/purge-demos/route");
const { createDemoSession, resetDatabase } = await import("../../../../utils/db");

const HOUR = 3_600_000;
const SECRET = "r".repeat(40);
const post = (authorization?: string) =>
	route.POST(
		new Request("http://localhost/api/maintenance/purge-demos", {
			method: "POST",
			headers: authorization ? { authorization } : {},
		}),
	);

describe("POST /api/maintenance/purge-demos (database)", () => {
	beforeEach(async () => {
		await resetDatabase();
		vi.stubEnv("MAINTENANCE_SECRET", SECRET);
	});

	it("deletes the demos expired over an hour ago and keeps the rest", async () => {
		const now = Date.now();
		const live = await createDemoSession({ expiresAt: new Date(now + HOUR) });
		const recent = await createDemoSession({ expiresAt: new Date(now - 30 * 60_000) });
		const old = await createDemoSession({ expiresAt: new Date(now - 2 * HOUR) });
		const response = await post(`Bearer ${SECRET}`);
		expect(response.status).toBe(200);
		expect(await response.json()).toEqual({ deleted: 1, remaining: false });
		const left = (await prisma.demoSession.findMany({ select: { id: true } })).map((d) => d.id).sort();
		expect(left).toEqual([live.id, recent.id].sort());
		expect(left).not.toContain(old.id);
	});

	it.each([
		["no header", undefined, SECRET],
		["wrong token", "Bearer wrong", SECRET],
		["no prefix", SECRET, SECRET],
		["unset secret", `Bearer ${SECRET}`, ""],
		["short secret", `Bearer ${"a".repeat(31)}`, "a".repeat(31)],
	])("answers 401 and deletes nothing for %s", async (_name, header, secret) => {
		vi.stubEnv("MAINTENANCE_SECRET", secret);
		await createDemoSession({ expiresAt: new Date(Date.now() - 5 * HOUR) });
		const response = await post(header);
		expect(response.status).toBe(401);
		expect(await response.text()).toBe("");
		expect(await prisma.demoSession.count()).toBe(1);
	});

	it("answers 500 with no body detail when the database read fails", async () => {
		const spy = vi.spyOn(prisma.demoSession, "findMany").mockRejectedValue(new Error("db down at 10.0.0.1"));
		try {
			const response = await post(`Bearer ${SECRET}`);
			expect(response.status).toBe(500);
			expect(await response.text()).toBe("");
		} finally {
			spy.mockRestore();
		}
	});

	it("still answers 200 with the count it managed when one delete fails", async () => {
		const now = Date.now();
		const ids: string[] = [];
		for (let i = 1; i <= 3; i++) ids.push((await createDemoSession({ expiresAt: new Date(now - (2 + i) * HOUR) })).id);
		const original = prisma.demoSession.deleteMany.bind(prisma.demoSession);
		const spy = vi.spyOn(prisma.demoSession, "deleteMany").mockImplementation(((args: { where?: { id?: string } }) => {
			if (args?.where?.id === ids[0]) throw new Error("boom");
			return original(args as never);
		}) as never);
		try {
			const response = await post(`Bearer ${SECRET}`);
			expect(response.status).toBe(200);
			expect(await response.json()).toEqual({ deleted: 2, remaining: true });
		} finally {
			spy.mockRestore();
		}
	});
});
