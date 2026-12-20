import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next-auth", () => ({ CredentialsSignin: class CredentialsSignin extends Error {} }));

import { prisma } from "@/lib/prisma";
import { createLoginAttempt, resetDatabase } from "../../../utils/db";

const {
	isSignInThrottled,
	isSwitchThrottled,
	recordFailedSignIn,
	recordSwitch,
	MAX_FAILED_SIGN_INS,
	MAX_ROLE_SWITCHES,
	THROTTLE_WINDOW_MS,
} = await import("@/lib/auth/login-throttle");

const minutesAgo = (n: number) => new Date(Date.now() - n * 60 * 1000);

describe("sign-in throttle", () => {
	beforeEach(async () => {
		await resetDatabase();
	});

	it("uses 5 failures in 15 minutes", () => {
		expect(MAX_FAILED_SIGN_INS).toBe(5);
		expect(THROTTLE_WINDOW_MS).toBe(15 * 60 * 1000);
	});

	it("is not throttled with no attempts, or 4 for the email", async () => {
		expect(await isSignInThrottled("ip1", "a@b.co")).toBe(false);
		for (let i = 0; i < 4; i++) await createLoginAttempt({ email: "a@b.co", ipHash: `ip-${i}` });
		expect(await isSignInThrottled("ip-new", "a@b.co")).toBe(false);
	});

	it("throttles an email after 5 failures from any IPs", async () => {
		for (let i = 0; i < 5; i++) await createLoginAttempt({ email: "a@b.co", ipHash: `ip-${i}` });
		expect(await isSignInThrottled("ip-new", "a@b.co")).toBe(true);
		expect(await isSignInThrottled("ip-new", "other@b.co")).toBe(false);
	});

	it("throttles an IP after 5 failures for any emails", async () => {
		for (let i = 0; i < 5; i++) await createLoginAttempt({ email: `e${i}@b.co`, ipHash: "ip-1" });
		expect(await isSignInThrottled("ip-1", "fresh@b.co")).toBe(true);
		expect(await isSignInThrottled("ip-1")).toBe(true);
		expect(await isSignInThrottled("ip-2", "fresh@b.co")).toBe(false);
	});

	it("does not count attempts older than 15 minutes", async () => {
		for (let i = 0; i < 5; i++) await createLoginAttempt({ email: "a@b.co", ipHash: "ip-1", createdAt: minutesAgo(16) });
		expect(await isSignInThrottled("ip-1", "a@b.co")).toBe(false);
	});

	it("counts an attempt just inside the window", async () => {
		for (let i = 0; i < 5; i++) await createLoginAttempt({ email: "a@b.co", ipHash: "ip-1", createdAt: minutesAgo(14) });
		expect(await isSignInThrottled("ip-1", "a@b.co")).toBe(true);
	});

	it("does not count role switches as failed sign-ins", async () => {
		for (let i = 0; i < 6; i++) await createLoginAttempt({ kind: "SWITCH", email: "a@b.co", ipHash: "ip-1" });
		expect(await isSignInThrottled("ip-1", "a@b.co")).toBe(false);
	});

	it("records an attempt with the email and IP hash, and prunes rows older than the window", async () => {
		await createLoginAttempt({ email: "old@b.co", createdAt: minutesAgo(30) });
		await createLoginAttempt({ email: "recent@b.co", createdAt: minutesAgo(5) });
		await recordFailedSignIn("a@b.co", "ip-1");
		const rows = await prisma.loginAttempt.findMany({ orderBy: { createdAt: "asc" } });
		expect(rows.map((r) => r.email).sort()).toEqual(["a@b.co", "recent@b.co"]);
		expect(rows.find((r) => r.email === "a@b.co")).toMatchObject({ kind: "FAILED_SIGN_IN", ipHash: "ip-1" });
	});
});

describe("role switch throttle", () => {
	beforeEach(async () => {
		await resetDatabase();
	});

	it("allows up to 10 switches and throttles the 11th by IP", async () => {
		expect(MAX_ROLE_SWITCHES).toBe(10);
		for (let i = 0; i < 9; i++) await recordSwitch(`e${i}@b.co`, "ip-1");
		expect(await isSwitchThrottled("ip-1", ["x@b.co"])).toBe(false);
		await recordSwitch("e9@b.co", "ip-1");
		expect(await isSwitchThrottled("ip-1", ["x@b.co"])).toBe(true);
		expect(await isSwitchThrottled("ip-2", ["x@b.co"])).toBe(false);
	});

	it("throttles by either login of the demo session, from any IP", async () => {
		for (let i = 0; i < 10; i++) await recordSwitch(i % 2 ? "owner@b.co" : "admin@b.co", `ip-${i}`);
		expect(await isSwitchThrottled("ip-new", ["owner@b.co", "admin@b.co"])).toBe(true);
		expect(await isSwitchThrottled("ip-new", ["other@b.co"])).toBe(false);
	});

	it("ignores failed sign-ins and old switches", async () => {
		for (let i = 0; i < 10; i++) await createLoginAttempt({ kind: "FAILED_SIGN_IN", email: "a@b.co", ipHash: "ip-1" });
		for (let i = 0; i < 10; i++)
			await createLoginAttempt({ kind: "SWITCH", email: "a@b.co", ipHash: "ip-1", createdAt: minutesAgo(20) });
		expect(await isSwitchThrottled("ip-1", ["a@b.co"])).toBe(false);
	});
});
