import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { findUnique, nextAuth } = vi.hoisted(() => ({
	findUnique: vi.fn(),
	nextAuth: vi.fn(() => ({ handlers: {}, auth: vi.fn(), signIn: vi.fn(), signOut: vi.fn() })),
}));
vi.mock("next-auth", () => ({ default: nextAuth, CredentialsSignin: class CredentialsSignin extends Error {} }));
vi.mock("next-auth/jwt", () => ({ getToken: vi.fn() }));
vi.mock("next-auth/providers/credentials", () => ({ default: vi.fn((options: object) => ({ id: "credentials", ...options })) }));
vi.mock("@/lib/auth/authorize", () => ({ authorize: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: { user: { findUnique } } }));

await import("@/auth");
type TestToken = {
	userId?: string;
	role?: string;
	demoSessionId?: string;
	demoExpiresAt?: number;
	demoExpired?: boolean;
	checkedAt?: number;
};
type TestUser = { id?: string; role?: string; demoSessionId?: string; demoExpiresAt?: number };
type JwtCallback = (args: { token: TestToken; user?: TestUser }) => Promise<TestToken | null>;
type SessionResult = {
	expires: string;
	demoExpired?: boolean;
	user?: { id?: string; role?: string; demoSessionId?: string; name?: string };
};
type SessionCallback = (args: { session: SessionResult; token: TestToken }) => SessionResult;

const config = (nextAuth.mock.calls[0] as unknown as [{ callbacks: { jwt: JwtCallback; session: SessionCallback } }])[0];
const { jwt, session } = config.callbacks;

const NOW = new Date("2026-12-18T12:00:00Z").getTime();
const MINUTE = 60 * 1000;
const LATER = NOW + 60 * MINUTE;
const live = { userId: "u1", role: "OWNER", demoSessionId: "d1", demoExpiresAt: LATER };

describe("auth jwt callback", () => {
	beforeEach(() => {
		vi.clearAllMocks();
		vi.useFakeTimers();
		vi.setSystemTime(NOW);
	});
	afterEach(() => {
		vi.useRealTimers();
	});

	it("puts the user, role, demo session, expiry and check time in the token at sign-in", async () => {
		const result = await jwt({ token: {}, user: { id: "u1", role: "OWNER", demoSessionId: "d1", demoExpiresAt: LATER } });
		expect(result).toMatchObject({ ...live, checkedAt: NOW });
		expect(findUnique).not.toHaveBeenCalled();
	});

	it.each([
		["demo session id", { id: "u1", role: "OWNER", demoExpiresAt: LATER }],
		["demo expiry", { id: "u1", role: "OWNER", demoSessionId: "d1" }],
		["role", { id: "u1", demoSessionId: "d1", demoExpiresAt: LATER }],
		["id", { role: "OWNER", demoSessionId: "d1", demoExpiresAt: LATER }],
	])("refuses a sign-in user without a %s", async (_name, user) => {
		expect(await jwt({ token: {}, user })).toBeNull();
	});

	it("keeps a recently checked token without a database call", async () => {
		const token = { ...live, checkedAt: NOW - 4 * MINUTE };
		expect(await jwt({ token })).toEqual(token);
		expect(findUnique).not.toHaveBeenCalled();
	});

	it("picks up a changed role and the demo expiry after the re-check interval, selecting the demo session", async () => {
		const newExpiry = new Date(LATER + MINUTE);
		findUnique.mockResolvedValue({ role: "ADMIN", demoSession: { expiresAt: newExpiry } });
		const result = await jwt({ token: { ...live, checkedAt: NOW - 6 * MINUTE } });
		expect(findUnique).toHaveBeenCalledWith({
			where: { id: "u1" },
			select: { role: true, demoSession: { select: { expiresAt: true } } },
		});
		expect(result).toMatchObject({ userId: "u1", role: "ADMIN", demoExpiresAt: newExpiry.getTime(), checkedAt: NOW });
	});

	it("re-checks a token that has no checkedAt", async () => {
		findUnique.mockResolvedValue({ role: "OWNER", demoSession: { expiresAt: new Date(LATER) } });
		await jwt({ token: { ...live } });
		expect(findUnique).toHaveBeenCalledTimes(1);
	});

	it("signs out (returns null) when the account was deleted", async () => {
		findUnique.mockResolvedValue(null);
		expect(await jwt({ token: { ...live, checkedAt: NOW - 6 * MINUTE } })).toBeNull();
	});

	it("turns a token past its demo expiry into demoExpired without a database call", async () => {
		const result = await jwt({ token: { ...live, demoExpiresAt: NOW - 1, checkedAt: NOW - MINUTE } });
		expect(result).toEqual({ demoExpired: true });
		expect(findUnique).not.toHaveBeenCalled();
	});

	it("treats expiry exactly now as expired", async () => {
		expect(await jwt({ token: { ...live, demoExpiresAt: NOW, checkedAt: NOW } })).toEqual({ demoExpired: true });
	});

	it("turns a token into demoExpired when the re-check finds the demo session expired", async () => {
		findUnique.mockResolvedValue({ role: "OWNER", demoSession: { expiresAt: new Date(NOW - 1000) } });
		expect(await jwt({ token: { ...live, checkedAt: NOW - 6 * MINUTE } })).toEqual({ demoExpired: true });
	});

	it("keeps an already demoExpired token as it is, without a database call", async () => {
		expect(await jwt({ token: { demoExpired: true } })).toEqual({ demoExpired: true });
		expect(findUnique).not.toHaveBeenCalled();
	});

	it.each([
		["user id", { role: "OWNER", demoSessionId: "d1", demoExpiresAt: LATER, checkedAt: NOW }],
		["role", { userId: "u1", demoSessionId: "d1", demoExpiresAt: LATER, checkedAt: NOW }],
		["demo session", { userId: "u1", role: "OWNER", demoExpiresAt: LATER, checkedAt: NOW }],
		["demo expiry", { userId: "u1", role: "OWNER", demoSessionId: "d1", checkedAt: NOW }],
	])("signs out a token without a %s, without a database call", async (_name, token) => {
		expect(await jwt({ token })).toBeNull();
		expect(findUnique).not.toHaveBeenCalled();
	});
});

describe("auth session callback", () => {
	const expires = "2026-12-19T12:00:00.000Z";

	beforeEach(() => {
		vi.useFakeTimers();
		vi.setSystemTime(NOW);
	});
	afterEach(() => {
		vi.useRealTimers();
	});

	it("copies the user id, role and demo session from the token", () => {
		const result = session({ session: { expires, user: {} }, token: { ...live, role: "ADMIN" } });
		expect(result.user).toMatchObject({ id: "u1", role: "ADMIN", demoSessionId: "d1" });
	});

	it.each([
		["no user id", { role: "OWNER", demoSessionId: "d1", demoExpiresAt: LATER }],
		["no role", { userId: "u1", demoSessionId: "d1", demoExpiresAt: LATER }],
		["no demo session", { userId: "u1", role: "OWNER", demoExpiresAt: LATER }],
		["an empty token", {}],
	])("returns no user and does not throw for a token with %s", (_name, token) => {
		let result: SessionResult | undefined;
		expect(() => {
			result = session({ session: { expires, user: { name: "x" } }, token });
		}).not.toThrow();
		expect(result).toEqual({ expires });
	});

	it("gives demoExpired and no user for a demoExpired token", () => {
		expect(session({ session: { expires, user: { name: "x" } }, token: { demoExpired: true } })).toEqual({
			expires,
			demoExpired: true,
		});
	});

	it("gives demoExpired and no user for a stale token whose demoExpiresAt has passed", () => {
		const result = session({ session: { expires, user: { name: "x" } }, token: { ...live, demoExpiresAt: NOW - 1 } });
		expect(result).toEqual({ expires, demoExpired: true });
		expect(result.user).toBeUndefined();
	});
});
