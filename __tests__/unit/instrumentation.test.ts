import { beforeEach, describe, expect, it, vi } from "vitest";

const { error } = vi.hoisted(() => ({ error: vi.fn() }));
vi.mock("@kithamm/logger", () => ({ createLogger: () => ({ error, info: vi.fn(), warn: vi.fn(), debug: vi.fn() }) }));

const { onRequestError } = await import("@/instrumentation");

const request = { path: "/classes", method: "GET", headers: { cookie: "session=secret" } };
const context = {
	routerKind: "App Router",
	routePath: "/classes",
	routeType: "render",
	renderSource: "react-server-components",
	revalidateReason: undefined,
} as const;

describe("onRequestError", () => {
	beforeEach(() => vi.clearAllMocks());

	it("logs the path, route and digest and passes the error", async () => {
		const err = Object.assign(new Error("boom"), { digest: "abc123" });
		await onRequestError(err, request, context);
		expect(error).toHaveBeenCalledTimes(1);
		const [, data, logged] = error.mock.calls[0];
		expect(data).toMatchObject({ path: "/classes", routePath: "/classes", digest: "abc123" });
		expect(logged).toBe(err);
	});

	it("never logs headers or the cookie", async () => {
		await onRequestError(new Error("boom"), request, context);
		expect(JSON.stringify(error.mock.calls)).not.toContain("secret");
	});

	it("handles a thrown non-error", async () => {
		await onRequestError("just a string", request, context);
		const [, data, logged] = error.mock.calls[0];
		expect(data.digest).toBeUndefined();
		expect(logged).toBeInstanceOf(Error);
	});

	it("drops the query string from the logged path", async () => {
		await onRequestError(new Error("boom"), { ...request, path: "/reset?token=hunter2&x=1" }, context);
		const [, data] = error.mock.calls[0];
		expect(data.path).toBe("/reset");
		expect(JSON.stringify(error.mock.calls)).not.toContain("hunter2");
	});
});
