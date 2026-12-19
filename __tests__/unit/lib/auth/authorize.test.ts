import { beforeEach, describe, expect, it, vi } from "vitest";

const { logError, findUnique, deleteMany, compare, isSignInThrottled, recordFailedSignIn, lockSignInAttempts, tx, transaction } =
	vi.hoisted(() => {
		const logError = vi.fn();
		const findUnique = vi.fn();
		const deleteMany = vi.fn();
		const tx = { user: { findUnique } };
		return {
			logError,
			findUnique,
			deleteMany,
			tx,
			transaction: vi.fn(async (callback: (client: typeof tx) => unknown) => callback(tx)),
			lockSignInAttempts: vi.fn(),
			compare: vi.fn(),
			isSignInThrottled: vi.fn(),
			recordFailedSignIn: vi.fn(),
		};
	});
vi.mock("next-auth", () => ({ CredentialsSignin: class CredentialsSignin extends Error {} }));
vi.mock("@/lib/prisma", () => ({ prisma: { user: { findUnique }, loginAttempt: { deleteMany }, $transaction: transaction } }));
vi.mock("@kithamm/logger", () => ({ createLogger: () => ({ error: logError, warn: vi.fn(), info: vi.fn(), debug: vi.fn() }) }));
vi.mock("bcryptjs", () => ({ default: { compare } }));
vi.mock("@/lib/auth/login-throttle", () => ({ isSignInThrottled, recordFailedSignIn, lockSignInAttempts }));

const { authorize } = await import("@/lib/auth/authorize");
const { TooManyAttempts, TOO_MANY_ATTEMPTS_CODE } = await import("@/lib/auth/errors");
const { hashIp } = await import("@/lib/auth/client-ip");

const NOW = new Date("2026-12-18T12:00:00Z");
const future = new Date(NOW.getTime() + 60 * 60 * 1000);
const user = {
	id: "u1",
	email: "a@b.co",
	name: "A",
	role: "OWNER",
	passwordHash: "real-hash",
	demoSession: { id: "d1", expiresAt: future },
};
const request = (ip = "203.0.113.5") => new Request("http://localhost/api/auth/callback/credentials", { headers: { "x-real-ip": ip } });

describe("authorize", () => {
	beforeEach(() => {
		vi.clearAllMocks();
		vi.stubEnv("AUTH_SECRET", "test-secret");
		vi.useFakeTimers();
		vi.setSystemTime(NOW);
		isSignInThrottled.mockResolvedValue(false);
		recordFailedSignIn.mockResolvedValue("attempt-1");
		return () => {
			vi.useRealTimers();
			vi.unstubAllEnvs();
		};
	});

	it("returns the user with the demo session and no password hash for a right login", async () => {
		findUnique.mockResolvedValue(user);
		compare.mockResolvedValue(true);
		const result = await authorize({ email: "a@b.co", password: "pw" }, request());
		expect(result).toEqual({
			id: "u1",
			email: "a@b.co",
			name: "A",
			role: "OWNER",
			demoSessionId: "d1",
			demoExpiresAt: future.getTime(),
		});
		expect(result).not.toHaveProperty("passwordHash");
		expect(compare).toHaveBeenCalledWith("pw", "real-hash");
	});

	it("deletes its own up-front attempt row after a right password", async () => {
		findUnique.mockResolvedValue(user);
		compare.mockResolvedValue(true);
		await authorize({ email: "a@b.co", password: "pw" }, request());
		expect(deleteMany).toHaveBeenCalledTimes(1);
		expect(deleteMany).toHaveBeenCalledWith({ where: { id: "attempt-1" } });
	});

	it("still signs the visitor in, and logs it, when the cleanup delete fails (feedback #9)", async () => {
		findUnique.mockResolvedValue(user);
		compare.mockResolvedValue(true);
		deleteMany.mockRejectedValueOnce(new Error("db blip"));
		const result = await authorize({ email: "a@b.co", password: "pw" }, request());
		expect(result).toMatchObject({ id: user.id, demoSessionId: "d1" });
		expect(logError).toHaveBeenCalledTimes(1);
	});

	it("keeps the attempt row after a wrong password or unknown email", async () => {
		findUnique.mockResolvedValue(user);
		compare.mockResolvedValue(false);
		await authorize({ email: "a@b.co", password: "bad" }, request());
		findUnique.mockResolvedValue(null);
		await authorize({ email: "x@y.co", password: "bad" }, request());
		expect(deleteMany).not.toHaveBeenCalled();
	});

	it("records the attempt inside the transaction but runs the bcrypt compare after it ends", async () => {
		let transactionDone = false;
		transaction.mockImplementationOnce(async (callback) => {
			const result = await callback(tx);
			transactionDone = true;
			return result;
		});
		findUnique.mockResolvedValue(user);
		compare.mockImplementation(async () => {
			expect(transactionDone).toBe(true);
			return true;
		});
		await authorize({ email: "a@b.co", password: "pw" }, request());
		expect(compare).toHaveBeenCalledTimes(1);
		expect(recordFailedSignIn.mock.invocationCallOrder[0]).toBeLessThan(compare.mock.invocationCallOrder[0]);
	});

	it("trims and lowercases the email before the lookup", async () => {
		findUnique.mockResolvedValue(user);
		compare.mockResolvedValue(true);
		await authorize({ email: "  A@B.CO ", password: "pw" }, request());
		expect(findUnique.mock.calls[0][0].where).toEqual({ email: "a@b.co" });
	});

	it("returns null for a wrong password and records one failed attempt", async () => {
		findUnique.mockResolvedValue(user);
		compare.mockResolvedValue(false);
		expect(await authorize({ email: "a@b.co", password: "bad" }, request("198.51.100.7"))).toBeNull();
		expect(recordFailedSignIn).toHaveBeenCalledTimes(1);
		expect(recordFailedSignIn).toHaveBeenCalledWith("a@b.co", hashIp("198.51.100.7"), tx);
	});

	it("returns null for an unknown email, comparing against a dummy hash, and records one failed attempt", async () => {
		findUnique.mockResolvedValue(null);
		compare.mockResolvedValue(false);
		expect(await authorize({ email: "x@y.co", password: "pw" }, request())).toBeNull();
		expect(compare).toHaveBeenCalledTimes(1);
		expect(compare.mock.calls[0][1]).toMatch(/^\$2[aby]\$/);
		expect(recordFailedSignIn).toHaveBeenCalledTimes(1);
	});

	it("returns null for an unknown email even if the compare were to succeed", async () => {
		findUnique.mockResolvedValue(null);
		compare.mockResolvedValue(true);
		expect(await authorize({ email: "x@y.co", password: "pw" }, request())).toBeNull();
	});

	it("returns null for a login whose demo session has expired, even with the right password", async () => {
		findUnique.mockResolvedValue({ ...user, demoSession: { id: "d1", expiresAt: new Date(NOW.getTime() - 1000) } });
		compare.mockResolvedValue(true);
		expect(await authorize({ email: "a@b.co", password: "pw" }, request())).toBeNull();
		expect(deleteMany).toHaveBeenCalledWith({ where: { id: "attempt-1" } });
	});

	it("locks per email and IP inside one transaction before the throttle check", async () => {
		findUnique.mockResolvedValue(user);
		compare.mockResolvedValue(true);
		await authorize({ email: "A@b.co", password: "pw" }, request("203.0.113.9"));
		expect(transaction).toHaveBeenCalledTimes(1);
		expect(lockSignInAttempts).toHaveBeenCalledWith(tx, "a@b.co", hashIp("203.0.113.9"));
		expect(lockSignInAttempts.mock.invocationCallOrder[0]).toBeLessThan(isSignInThrottled.mock.invocationCallOrder[0]);
	});

	it("treats a demo session expiring exactly now as expired", async () => {
		findUnique.mockResolvedValue({ ...user, demoSession: { id: "d1", expiresAt: new Date(NOW.getTime()) } });
		compare.mockResolvedValue(true);
		expect(await authorize({ email: "a@b.co", password: "pw" }, request())).toBeNull();
	});

	it("throws too_many_attempts before any lookup or password check when throttled", async () => {
		isSignInThrottled.mockResolvedValue(true);
		const attempt = authorize({ email: "a@b.co", password: "pw" }, request());
		await expect(attempt).rejects.toBeInstanceOf(TooManyAttempts);
		await expect(attempt).rejects.toMatchObject({ code: TOO_MANY_ATTEMPTS_CODE });
		expect(findUnique).not.toHaveBeenCalled();
		expect(compare).not.toHaveBeenCalled();
		expect(recordFailedSignIn).not.toHaveBeenCalled();
	});

	it("checks the throttle with the hashed client IP and the email, never the plain IP", async () => {
		findUnique.mockResolvedValue(user);
		compare.mockResolvedValue(true);
		await authorize({ email: "A@b.co", password: "pw" }, request("203.0.113.9"));
		expect(isSignInThrottled).toHaveBeenCalledWith(hashIp("203.0.113.9"), "a@b.co", tx);
		expect(isSignInThrottled.mock.calls[0][0]).not.toContain("203.0.113.9");
	});

	it.each([
		["not an object", undefined],
		["missing password", { email: "a@b.co" }],
		["empty password", { email: "a@b.co", password: "" }],
		["invalid email", { email: "nope", password: "pw" }],
		["email over 254 characters", { email: `${"a".repeat(250)}@b.co`, password: "pw" }],
		["password over 128 characters", { email: "a@b.co", password: "p".repeat(129) }],
		["non-string password", { email: "a@b.co", password: 123 }],
	])("returns null for bad input (%s) without touching anything", async (_name, raw) => {
		expect(await authorize(raw, request())).toBeNull();
		expect(findUnique).not.toHaveBeenCalled();
		expect(compare).not.toHaveBeenCalled();
		expect(isSignInThrottled).not.toHaveBeenCalled();
		expect(recordFailedSignIn).not.toHaveBeenCalled();
	});

	it("accepts a password of exactly 128 characters", async () => {
		findUnique.mockResolvedValue(user);
		compare.mockResolvedValue(true);
		expect(await authorize({ email: "a@b.co", password: "p".repeat(128) }, request())).not.toBeNull();
	});
});
