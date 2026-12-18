import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { findUnique, nextAuth } = vi.hoisted(() => ({
	findUnique: vi.fn(),
	nextAuth: vi.fn(() => ({ handlers: {}, auth: vi.fn(), signIn: vi.fn(), signOut: vi.fn() })),
}));
vi.mock("next-auth", () => ({ default: nextAuth }));
vi.mock("next-auth/providers/credentials", () => ({ default: vi.fn(() => ({ id: "credentials" })) }));
vi.mock("@/lib/auth/authorize", () => ({ authorize: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: { user: { findUnique } } }));

await import("@/auth");
type TestToken = { userId?: string; role?: string; checkedAt?: number };
type JwtCallback = (args: { token: TestToken; user?: { id: string; role: string } }) => Promise<TestToken | null>;
type SessionResult = { expires: string; user?: { id?: string; role?: string; name?: string } };
type SessionCallback = (args: { session: SessionResult; token: TestToken }) => SessionResult;

const callbacks = (nextAuth.mock.calls[0] as unknown as [{ callbacks: { jwt: JwtCallback; session: SessionCallback } }])[0].callbacks;
const { jwt, session } = callbacks;

const NOW = new Date("2026-12-18T12:00:00Z").getTime();
const MINUTE = 60 * 1000;

describe("auth jwt callback", () => {
	beforeEach(() => {
		vi.clearAllMocks();
		vi.useFakeTimers();
		vi.setSystemTime(NOW);
	});
	afterEach(() => {
		vi.useRealTimers();
	});

	it("puts the user id, role and check time in the token at sign-in", async () => {
		const result = await jwt({ token: {}, user: { id: "u1", role: "OWNER" } });
		expect(result).toMatchObject({ userId: "u1", role: "OWNER", checkedAt: NOW });
		expect(findUnique).not.toHaveBeenCalled();
	});

	it("keeps a recently checked token without a database call", async () => {
		const token = { userId: "u1", role: "OWNER", checkedAt: NOW - 4 * MINUTE };
		expect(await jwt({ token })).toEqual(token);
		expect(findUnique).not.toHaveBeenCalled();
	});

	it("picks up a changed role after the re-check interval", async () => {
		findUnique.mockResolvedValue({ role: "ADMIN" });
		const result = await jwt({ token: { userId: "u1", role: "OWNER", checkedAt: NOW - 6 * MINUTE } });
		expect(findUnique).toHaveBeenCalledWith({ where: { id: "u1" }, select: { role: true } });
		expect(result).toMatchObject({ userId: "u1", role: "ADMIN", checkedAt: NOW });
	});

	it("re-checks a token that has no checkedAt", async () => {
		findUnique.mockResolvedValue({ role: "OWNER" });
		await jwt({ token: { userId: "u1", role: "OWNER" } });
		expect(findUnique).toHaveBeenCalledTimes(1);
	});

	it("signs out (returns null) when the account was deleted", async () => {
		findUnique.mockResolvedValue(null);
		expect(await jwt({ token: { userId: "u1", role: "OWNER", checkedAt: NOW - 6 * MINUTE } })).toBeNull();
	});

	it("signs out a token without a user id, without a database call", async () => {
		expect(await jwt({ token: { role: "OWNER", checkedAt: NOW } })).toBeNull();
		expect(findUnique).not.toHaveBeenCalled();
	});

	it("signs out a token without a role, without a database call", async () => {
		expect(await jwt({ token: { userId: "u1", checkedAt: NOW } })).toBeNull();
		expect(findUnique).not.toHaveBeenCalled();
	});
});

describe("auth session callback", () => {
	const expires = "2026-12-19T12:00:00.000Z";

	it("copies the user id and role from the token", () => {
		const result = session({ session: { expires, user: {} }, token: { userId: "u1", role: "ADMIN" } });
		expect(result.user).toMatchObject({ id: "u1", role: "ADMIN" });
	});

	it.each([
		["no user id", { role: "OWNER" }],
		["no role", { userId: "u1" }],
		["an empty token", {}],
	])("returns no user and does not throw for a token with %s", (_name, token) => {
		let result: SessionResult | undefined;
		expect(() => {
			result = session({ session: { expires, user: { name: "x" } }, token });
		}).not.toThrow();
		expect(result).toEqual({ expires });
	});
});
