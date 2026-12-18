import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getClientIp, hashIp } from "@/lib/auth/client-ip";

const headers = (init: Record<string, string>) => new Headers(init);

describe("getClientIp", () => {
	it("prefers X-Real-IP", () => {
		expect(getClientIp(headers({ "x-real-ip": "203.0.113.1", "x-forwarded-for": "1.1.1.1, 2.2.2.2" }))).toBe("203.0.113.1");
	});

	it("uses the last X-Forwarded-For entry, never the first (client-supplied) one", () => {
		expect(getClientIp(headers({ "x-forwarded-for": "6.6.6.6, 10.0.0.1, 203.0.113.2" }))).toBe("203.0.113.2");
	});

	it("uses a single X-Forwarded-For entry", () => {
		expect(getClientIp(headers({ "x-forwarded-for": "203.0.113.3" }))).toBe("203.0.113.3");
	});

	it("ignores blank entries and whitespace", () => {
		expect(getClientIp(headers({ "x-forwarded-for": "6.6.6.6,  203.0.113.4 , " }))).toBe("203.0.113.4");
	});

	it("falls back to X-Forwarded-For when X-Real-IP is blank", () => {
		expect(getClientIp(headers({ "x-real-ip": "  ", "x-forwarded-for": "203.0.113.5" }))).toBe("203.0.113.5");
	});

	it("returns unknown with neither header, or no headers at all", () => {
		expect(getClientIp(headers({}))).toBe("unknown");
		expect(getClientIp(null)).toBe("unknown");
		expect(getClientIp(undefined)).toBe("unknown");
	});
});

describe("hashIp", () => {
	beforeEach(() => {
		vi.stubEnv("AUTH_SECRET", "test-secret");
	});
	afterEach(() => {
		vi.unstubAllEnvs();
	});

	it("is stable for one IP and differs between IPs", () => {
		expect(hashIp("203.0.113.1")).toBe(hashIp("203.0.113.1"));
		expect(hashIp("203.0.113.1")).not.toBe(hashIp("203.0.113.2"));
	});

	it("never contains the IP", () => {
		expect(hashIp("203.0.113.1")).not.toContain("203.0.113.1");
		expect(hashIp("203.0.113.1")).toMatch(/^[0-9a-f]{64}$/);
	});

	it("depends on the secret", () => {
		const first = hashIp("203.0.113.1");
		vi.stubEnv("AUTH_SECRET", "another-secret");
		expect(hashIp("203.0.113.1")).not.toBe(first);
	});

	it("throws without AUTH_SECRET", () => {
		vi.stubEnv("AUTH_SECRET", "");
		expect(() => hashIp("203.0.113.1")).toThrow(/AUTH_SECRET/);
	});
});
