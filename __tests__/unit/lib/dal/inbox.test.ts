import { beforeEach, describe, expect, it, vi } from "vitest";

const { auth, prismaMock } = vi.hoisted(() => ({
	auth: vi.fn(),
	prismaMock: { demoEmail: { findMany: vi.fn(), findFirst: vi.fn(), updateMany: vi.fn() } },
}));
vi.mock("server-only", () => ({}));
vi.mock("@/auth", () => ({ auth }));
vi.mock("next-auth", () => ({ CredentialsSignin: class CredentialsSignin extends Error {} }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));

const { listInboxEmails, findInboxEmail } = await import("@/lib/dal/inbox");
const { markEmailRead } = await import("@/app/actions/inbox");

const signedOut = [
	["signed out", null],
	["expired", { expires: "x", demoExpired: true }],
] as const;

describe("inbox DAL and mark read, before any database call", () => {
	beforeEach(() => vi.clearAllMocks());

	it.each(signedOut)("listInboxEmails throws when %s", async (_name, session) => {
		auth.mockResolvedValue(session);
		await expect(listInboxEmails()).rejects.toThrow();
		expect(prismaMock.demoEmail.findMany).not.toHaveBeenCalled();
	});

	it.each(signedOut)("findInboxEmail throws when %s", async (_name, session) => {
		auth.mockResolvedValue(session);
		await expect(findInboxEmail("cabcdefghijklmnopqrstuvwx")).rejects.toThrow();
		expect(prismaMock.demoEmail.findFirst).not.toHaveBeenCalled();
	});

	it.each(signedOut)("markEmailRead returns the DAL error when %s", async (_name, session) => {
		auth.mockResolvedValue(session);
		const result = await markEmailRead("cabcdefghijklmnopqrstuvwx");
		expect(result.ok).toBe(false);
		expect(prismaMock.demoEmail.updateMany).not.toHaveBeenCalled();
	});
});
