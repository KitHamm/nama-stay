import { beforeEach, describe, expect, it, vi } from "vitest";

const { auth } = vi.hoisted(() => ({ auth: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/auth", () => ({ auth }));
vi.mock("next/navigation", () => ({
	redirect: (to: string) => {
		throw new Error(`REDIRECT:${to}`);
	},
}));

const { isDalError, requireAdmin, requireUser, requireUserPage } = await import("@/lib/dal");

describe("DAL", () => {
	beforeEach(() => {
		vi.clearAllMocks();
	});

	it("rejects a missing session before any Prisma call", async () => {
		auth.mockResolvedValue(null);
		const result = await requireUser();
		expect(isDalError(result)).toBe(true);
		expect(result).toMatchObject({ ok: false, code: "NOT_AUTHORIZED" });
	});

	it("rejects a session without the admin role", async () => {
		auth.mockResolvedValue({ user: { id: "u1", role: "OWNER" } });
		const result = await requireAdmin();
		expect(result).toMatchObject({ ok: false, code: "FORBIDDEN" });
	});

	it("returns the session for the right role", async () => {
		auth.mockResolvedValue({ user: { id: "a1", role: "ADMIN" } });
		const result = await requireAdmin();
		expect(isDalError(result)).toBe(false);
	});

	it("redirects pages to sign-in when there is no session", async () => {
		auth.mockResolvedValue(null);
		await expect(requireUserPage()).rejects.toThrow("REDIRECT:/sign-in");
	});
});
