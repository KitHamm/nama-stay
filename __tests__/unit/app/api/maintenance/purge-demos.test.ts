import { beforeEach, describe, expect, it, vi } from "vitest";

const { purgeExpiredDemos, logCalls } = vi.hoisted(() => ({
	purgeExpiredDemos: vi.fn(),
	logCalls: [] as { level: string; args: unknown[] }[],
}));
vi.mock("@/lib/demo/purge-expired-demos", () => ({ purgeExpiredDemos }));
vi.mock("@kithamm/logger", () => {
	const at =
		(level: string) =>
		(...args: unknown[]) =>
			void logCalls.push({ level, args });
	return { createLogger: () => ({ info: at("info"), warn: at("warn"), error: at("error"), debug: at("debug") }) };
});

const route = await import("@/app/api/maintenance/purge-demos/route");

const SECRET = "m".repeat(40);
const post = (headers: Record<string, string> = {}) =>
	route.POST(new Request("http://localhost/api/maintenance/purge-demos", { method: "POST", headers }));

describe("POST /api/maintenance/purge-demos", () => {
	beforeEach(() => {
		purgeExpiredDemos.mockReset();
		purgeExpiredDemos.mockResolvedValue({ deleted: 3, failed: 0, remaining: false });
		logCalls.length = 0;
		vi.stubEnv("MAINTENANCE_SECRET", SECRET);
	});

	it("exports POST only", () => {
		expect(Object.keys(route).filter((k) => ["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD"].includes(k))).toEqual(["POST"]);
	});

	it("answers 200 with exactly deleted and remaining for the right secret", async () => {
		const response = await post({ authorization: `Bearer ${SECRET}` });
		expect(response.status).toBe(200);
		expect(await response.json()).toEqual({ deleted: 3, remaining: false });
	});

	it("does not leak the failed count in the body", async () => {
		purgeExpiredDemos.mockResolvedValue({ deleted: 1, failed: 2, remaining: true });
		const body = await (await post({ authorization: `Bearer ${SECRET}` })).json();
		expect(Object.keys(body).sort()).toEqual(["deleted", "remaining"]);
	});

	it.each([
		["no header", {}],
		["wrong token", { authorization: `Bearer ${"x".repeat(40)}` }],
		["no Bearer prefix", { authorization: SECRET }],
	])("answers a bare 401 and purges nothing for %s", async (_name, headers) => {
		const response = await post(headers);
		expect(response.status).toBe(401);
		expect(await response.text()).toBe("");
		expect(purgeExpiredDemos).not.toHaveBeenCalled();
	});

	it("answers the same bare 401 when the secret is unset", async () => {
		vi.stubEnv("MAINTENANCE_SECRET", "");
		const response = await post({ authorization: "Bearer " });
		expect(response.status).toBe(401);
		expect(await response.text()).toBe("");
		expect(purgeExpiredDemos).not.toHaveBeenCalled();
	});

	it("answers 401 when the secret is under 32 characters, even if the header carries it", async () => {
		const short = "a".repeat(31);
		vi.stubEnv("MAINTENANCE_SECRET", short);
		const response = await post({ authorization: `Bearer ${short}` });
		expect(response.status).toBe(401);
		expect(await response.text()).toBe("");
		expect(purgeExpiredDemos).not.toHaveBeenCalled();
	});

	it("gives a wrong-token 401 and a not-configured 401 the same headers and body", async () => {
		const wrong = await post({ authorization: "Bearer nope" });
		vi.stubEnv("MAINTENANCE_SECRET", "");
		const unset = await post({ authorization: "Bearer nope" });
		expect([...unset.headers]).toEqual([...wrong.headers]);
		expect(await unset.text()).toBe(await wrong.text());
	});

	it("answers 500 with an empty body and logs the error when the purge throws", async () => {
		purgeExpiredDemos.mockRejectedValue(new Error("connection refused"));
		const response = await post({ authorization: `Bearer ${SECRET}` });
		expect(response.status).toBe(500);
		expect(await response.text()).toBe("");
		expect(logCalls.some((c) => c.level === "error")).toBe(true);
	});

	it("never logs the secret", async () => {
		await post({ authorization: `Bearer ${SECRET}` });
		await post({ authorization: "Bearer wrong" });
		expect(JSON.stringify(logCalls)).not.toContain(SECRET);
	});
});
