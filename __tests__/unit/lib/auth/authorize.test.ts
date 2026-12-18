import { beforeEach, describe, expect, it, vi } from "vitest";

const { findUnique, compare } = vi.hoisted(() => ({ findUnique: vi.fn(), compare: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: { user: { findUnique } } }));
vi.mock("bcryptjs", () => ({ default: { compare } }));

const { authorize } = await import("@/lib/auth/authorize");

const user = { id: "u1", email: "a@b.co", name: "A", role: "OWNER", passwordHash: "real-hash" };

describe("authorize", () => {
	beforeEach(() => {
		vi.clearAllMocks();
	});

	it("returns the user without the password hash for a right login", async () => {
		findUnique.mockResolvedValue(user);
		compare.mockResolvedValue(true);
		const result = await authorize({ email: "a@b.co", password: "pw" });
		expect(result).toEqual({ id: "u1", email: "a@b.co", name: "A", role: "OWNER" });
		expect(compare).toHaveBeenCalledWith("pw", "real-hash");
	});

	it("trims and lowercases the email before the lookup", async () => {
		findUnique.mockResolvedValue(user);
		compare.mockResolvedValue(true);
		await authorize({ email: "  A@B.CO ", password: "pw" });
		expect(findUnique).toHaveBeenCalledWith({ where: { email: "a@b.co" } });
	});

	it("returns null for a wrong password", async () => {
		findUnique.mockResolvedValue(user);
		compare.mockResolvedValue(false);
		expect(await authorize({ email: "a@b.co", password: "bad" })).toBeNull();
	});

	it("returns null for an unknown email, still comparing against a dummy hash", async () => {
		findUnique.mockResolvedValue(null);
		compare.mockResolvedValue(false);
		expect(await authorize({ email: "x@y.co", password: "pw" })).toBeNull();
		expect(compare).toHaveBeenCalledTimes(1);
		expect(compare.mock.calls[0][1]).toMatch(/^\$2[aby]\$/);
	});

	it("returns null for an unknown email even if the compare were to succeed", async () => {
		findUnique.mockResolvedValue(null);
		compare.mockResolvedValue(true);
		expect(await authorize({ email: "x@y.co", password: "pw" })).toBeNull();
	});

	it.each([
		["not an object", undefined],
		["missing password", { email: "a@b.co" }],
		["empty password", { email: "a@b.co", password: "" }],
		["invalid email", { email: "nope", password: "pw" }],
		["email over 254 characters", { email: `${"a".repeat(250)}@b.co`, password: "pw" }],
		["password over 128 characters", { email: "a@b.co", password: "p".repeat(129) }],
		["non-string password", { email: "a@b.co", password: 123 }],
	])("returns null for bad input (%s) without touching the database", async (_name, raw) => {
		expect(await authorize(raw)).toBeNull();
		expect(findUnique).not.toHaveBeenCalled();
		expect(compare).not.toHaveBeenCalled();
	});

	it("accepts a password of exactly 128 characters", async () => {
		findUnique.mockResolvedValue(user);
		compare.mockResolvedValue(true);
		expect(await authorize({ email: "a@b.co", password: "p".repeat(128) })).not.toBeNull();
	});
});
