import { beforeEach, describe, expect, it, vi } from "vitest";

const { auth } = vi.hoisted(() => ({ auth: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/auth", () => ({ auth }));
vi.mock("next-auth", () => ({ CredentialsSignin: class CredentialsSignin extends Error {} }));
vi.mock("next/navigation", () => ({
	redirect: (to: string) => {
		throw new Error(`REDIRECT:${to}`);
	},
}));

const { getSignedInUser, isDalError, requireAdmin, requireAdminPage, requireOwner, requireOwnerPage, requireUser, requireUserPage } =
	await import("@/lib/dal");

const owner = { user: { id: "o1", role: "OWNER", demoSessionId: "d1" } };
const admin = { user: { id: "a1", role: "ADMIN", demoSessionId: "d1" } };
const expired = { expires: "x", demoExpired: true };

describe("DAL", () => {
	beforeEach(() => {
		vi.clearAllMocks();
	});

	it.each([
		["requireUser", requireUser],
		["requireAdmin", requireAdmin],
		["requireOwner", requireOwner],
	])("%s rejects a missing session", async (_name, helper) => {
		auth.mockResolvedValue(null);
		const result = await helper();
		expect(isDalError(result)).toBe(true);
		expect(result).toMatchObject({ ok: false, code: "NOT_AUTHORIZED" });
	});

	it("rejects an owner session as admin, and an admin session as owner", async () => {
		auth.mockResolvedValue(owner);
		expect(await requireAdmin()).toMatchObject({ ok: false, code: "FORBIDDEN" });
		auth.mockResolvedValue(admin);
		expect(await requireOwner()).toMatchObject({ ok: false, code: "FORBIDDEN" });
	});

	it("returns the session for the right role", async () => {
		auth.mockResolvedValue(admin);
		expect(isDalError(await requireAdmin())).toBe(false);
		auth.mockResolvedValue(owner);
		expect(isDalError(await requireOwner())).toBe(false);
		expect(isDalError(await requireUser())).toBe(false);
	});

	it("returns EXPIRED with the expired message for an expired demo session, in every helper", async () => {
		auth.mockResolvedValue(expired);
		for (const helper of [requireUser, requireAdmin, requireOwner]) {
			expect(await helper()).toMatchObject({
				ok: false,
				code: "EXPIRED",
				message: "Your demo account has expired. Create a new one.",
			});
		}
	});

	it("redirects pages to sign-in when there is no session", async () => {
		auth.mockResolvedValue(null);
		await expect(requireUserPage()).rejects.toThrow("REDIRECT:/sign-in");
	});

	it("sends a signed-out visitor to sign-in with the way back to the page, and no role notice", async () => {
		auth.mockResolvedValue(null);
		await expect(requireUserPage("/inbox/x")).rejects.toThrow("REDIRECT:/sign-in?next=%2Finbox%2Fx");
	});

	it("sends an expired session on a page with a path to the expired sign-in", async () => {
		auth.mockResolvedValue(expired);
		await expect(requireUserPage("/inbox/x")).rejects.toThrow("REDIRECT:/sign-in?expired=1");
	});

	it("redirects pages to the expired sign-in for an expired session", async () => {
		auth.mockResolvedValue(expired);
		await expect(requireUserPage()).rejects.toThrow("REDIRECT:/sign-in?expired=1");
		await expect(requireOwnerPage("/account")).rejects.toThrow("REDIRECT:/sign-in?expired=1");
		await expect(requireAdminPage("/admin")).rejects.toThrow("REDIRECT:/sign-in?expired=1");
	});

	it("sends a signed-out visitor to sign-in with the role notice and a way back", async () => {
		auth.mockResolvedValue(null);
		await expect(requireOwnerPage("/account/x")).rejects.toThrow("REDIRECT:/sign-in?need=owner&next=%2Faccount%2Fx");
		await expect(requireAdminPage("/admin")).rejects.toThrow("REDIRECT:/sign-in?need=admin&next=%2Fadmin");
	});

	it("sends the wrong role to sign-in with the notice for the role the page needs", async () => {
		auth.mockResolvedValue(owner);
		await expect(requireAdminPage("/admin")).rejects.toThrow("REDIRECT:/sign-in?need=admin&next=%2Fadmin");
		auth.mockResolvedValue(admin);
		await expect(requireOwnerPage("/account")).rejects.toThrow("REDIRECT:/sign-in?need=owner&next=%2Faccount");
	});

	it("returns the session to the right role on a page", async () => {
		auth.mockResolvedValue(admin);
		expect(await requireAdminPage("/admin")).toBe(admin);
	});

	it("getSignedInUser returns the user, or null for none or an expired session", async () => {
		auth.mockResolvedValue(owner);
		expect(await getSignedInUser()).toEqual(owner.user);
		auth.mockResolvedValue(null);
		expect(await getSignedInUser()).toBeNull();
		auth.mockResolvedValue(expired);
		expect(await getSignedInUser()).toBeNull();
	});
});
