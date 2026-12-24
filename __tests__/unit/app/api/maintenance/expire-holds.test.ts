import { beforeEach, describe, expect, it, vi } from "vitest";

const { expireHolds } = vi.hoisted(() => ({ expireHolds: vi.fn() }));
vi.mock("@/lib/waitlist/expire-holds", () => ({ expireHolds }));
vi.mock("@kithamm/logger", () => ({ createLogger: () => ({ info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() }) }));

const route = await import("@/app/api/maintenance/expire-holds/route");

const SECRET = "m".repeat(40);
const post = (headers: Record<string, string> = {}) =>
	route.POST(new Request("http://localhost/api/maintenance/expire-holds", { method: "POST", headers }));

describe("POST /api/maintenance/expire-holds", () => {
	beforeEach(() => {
		expireHolds.mockReset();
		expireHolds.mockResolvedValue({ settled: 2, failed: 1, remaining: true });
		vi.stubEnv("MAINTENANCE_SECRET", SECRET);
	});

	it("exports POST only", () => {
		expect(Object.keys(route).filter((k) => ["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD"].includes(k))).toEqual(["POST"]);
	});

	it("answers 200 with settled and remaining for the right secret", async () => {
		const response = await post({ authorization: `Bearer ${SECRET}` });
		expect(response.status).toBe(200);
		expect(await response.json()).toEqual({ settled: 2, remaining: true });
	});

	it.each([
		["no header", {}],
		["a wrong token", { authorization: `Bearer ${"x".repeat(40)}` }],
		["no Bearer prefix", { authorization: SECRET }],
	])("answers a bare 401 and runs nothing for %s", async (_name, headers) => {
		const response = await post(headers);
		expect(response.status).toBe(401);
		expect(await response.text()).toBe("");
		expect(expireHolds).not.toHaveBeenCalled();
	});

	it("refuses everything when no secret is configured", async () => {
		vi.stubEnv("MAINTENANCE_SECRET", "");
		expect((await post({ authorization: "Bearer " })).status).toBe(401);
		expect(expireHolds).not.toHaveBeenCalled();
	});

	it("answers a bare 500 when the job can't run", async () => {
		expireHolds.mockRejectedValue(new Error("db down"));
		const response = await post({ authorization: `Bearer ${SECRET}` });
		expect(response.status).toBe(500);
		expect(await response.text()).toBe("");
	});
});
