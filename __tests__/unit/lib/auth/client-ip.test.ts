import { createHmac } from "node:crypto";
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

	it("gives every IPv6 address in one /64 the same hash, and another /64 a different one", () => {
		const a = hashIp("2001:db8:1:2::1");
		expect(hashIp("2001:db8:1:2:aaaa:bbbb:cccc:dddd")).toBe(a);
		expect(hashIp("2001:0DB8:0001:0002::ffff")).toBe(a);
		expect(hashIp("2001:db8:1:3::1")).not.toBe(a);
		expect(hashIp("2001:db8:2:2::1")).not.toBe(a);
	});

	it("hashes an IPv4-mapped IPv6 address as its IPv4 address", () => {
		expect(hashIp("::ffff:203.0.113.1")).toBe(hashIp("203.0.113.1"));
		expect(hashIp("::ffff:cb00:7101")).toBe(hashIp("203.0.113.1"));
		expect(hashIp("::ffff:203.0.113.2")).not.toBe(hashIp("203.0.113.1"));
	});

	it("leaves IPv4 and unreadable values hashed as they were", () => {
		const expected = (value: string) => createHmac("sha256", "test-secret").update(`ip:${value}`).digest("hex");
		expect(hashIp("203.0.113.1")).toBe(expected("203.0.113.1"));
		expect(hashIp("unknown")).toBe(expected("unknown"));
		expect(hashIp("not:an:ip")).toBe(expected("not:an:ip"));
	});

	it("throws without AUTH_SECRET", () => {
		vi.stubEnv("AUTH_SECRET", "");
		expect(() => hashIp("203.0.113.1")).toThrow(/AUTH_SECRET/);
	});
});
