import { beforeEach, describe, expect, it, vi } from "vitest";

const { auth, revalidatePath } = vi.hoisted(() => ({ auth: vi.fn(), revalidatePath: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/auth", () => ({ auth }));
vi.mock("next-auth", () => ({ CredentialsSignin: class CredentialsSignin extends Error {} }));
vi.mock("next/cache", () => ({ revalidatePath }));

const { prisma } = await import("@/lib/prisma");
const { createDemoSession } = await import("@/lib/demo/create-demo-session");
const { findInboxEmail, listInboxEmails } = await import("@/lib/dal/inbox");
const { markEmailRead } = await import("@/app/actions/inbox");
const { resetDatabase } = await import("../../../utils/db");

type Studio = { demoSessionId: string; ownerId: string; adminId: string };

async function makeStudio(ipHash: string): Promise<Studio> {
	const result = await createDemoSession(ipHash);
	if (result.status !== "created") throw new Error("expected created");
	const users = await prisma.user.findMany({ where: { demoSessionId: result.demoSessionId } });
	return {
		demoSessionId: result.demoSessionId,
		ownerId: users.find((u) => u.role === "OWNER")!.id,
		adminId: users.find((u) => u.role === "ADMIN")!.id,
	};
}

const signInAs = (studio: Studio, role: "OWNER" | "ADMIN" = "OWNER") =>
	auth.mockResolvedValue({ user: { id: role === "OWNER" ? studio.ownerId : studio.adminId, role, demoSessionId: studio.demoSessionId } });

const addEmail = (studio: Studio, subject: string, sentAt: Date, readAt: Date | null = null) =>
	prisma.demoEmail.create({
		data: {
			demoSessionId: studio.demoSessionId,
			fromName: "Nama-Stay",
			fromAddress: "hello@nama-stay.example",
			toName: "Demo dog owner",
			toAddress: "owner@nama-stay.demo",
			subject,
			paragraphs: ["Hello,", `Body of ${subject}`],
			signOff: "Nama-Stay (a fictional studio)",
			sentAt,
			readAt,
		},
	});

describe("inbox DAL and mark read against the database", () => {
	let mine: Studio;
	let theirs: Studio;

	beforeEach(async () => {
		vi.clearAllMocks();
		await resetDatabase();
		mine = await makeStudio("ip-1");
		theirs = await makeStudio("ip-2");
		signInAs(mine);
	});

	it("lists the demo's messages newest first with unread and the preview", async () => {
		await addEmail(mine, "Old", new Date("2026-12-19T10:00:00Z"), new Date());
		await addEmail(mine, "New", new Date("2026-12-19T12:00:00Z"));
		await addEmail(mine, "Middle", new Date("2026-12-19T11:00:00Z"));
		const list = await listInboxEmails();
		expect(list.map((e) => e.subject)).toEqual(["New", "Middle", "Old"]);
		expect(list.map((e) => e.unread)).toEqual([true, true, false]);
		expect(list[0].preview).toBe("To Demo dog owner. Body of New");
	});

	it("is empty for a new demo and never lists another demo's messages", async () => {
		expect(await listInboxEmails()).toEqual([]);
		await addEmail(theirs, "Theirs", new Date());
		expect(await listInboxEmails()).toEqual([]);
	});

	it("shows owner and admin of one demo the same list and the same read state", async () => {
		const row = await addEmail(mine, "Shared", new Date());
		signInAs(mine, "ADMIN");
		expect((await listInboxEmails()).map((e) => e.id)).toEqual([row.id]);
		expect((await findInboxEmail(row.id))?.unread).toBe(true);
		await markEmailRead(row.id);
		signInAs(mine, "OWNER");
		expect((await listInboxEmails())[0].unread).toBe(false);
	});

	it("finds one message with addresses formatted and its body", async () => {
		const row = await addEmail(mine, "Hello", new Date("2026-12-19T14:05:00Z"));
		const found = await findInboxEmail(row.id);
		expect(found).toMatchObject({
			id: row.id,
			subject: "Hello",
			from: "Nama-Stay <hello@nama-stay.example>",
			to: "Demo dog owner <owner@nama-stay.demo>",
			paragraphs: ["Hello,", "Body of Hello"],
			signOff: "Nama-Stay (a fictional studio)",
			unread: true,
		});
	});

	it("treats another demo's message and made-up ids as missing", async () => {
		const row = await addEmail(theirs, "Theirs", new Date());
		expect(await findInboxEmail(row.id)).toBeNull();
		expect(await findInboxEmail("does-not-exist")).toBeNull();
		expect(await findInboxEmail("")).toBeNull();
	});

	it("markEmailRead sets readAt once and a second call leaves it unchanged", async () => {
		const row = await addEmail(mine, "Mark", new Date());
		const first = await markEmailRead(row.id);
		expect(first.ok).toBe(true);
		const readAt = (await prisma.demoEmail.findUniqueOrThrow({ where: { id: row.id } })).readAt;
		expect(readAt).not.toBeNull();
		await new Promise((resolve) => setTimeout(resolve, 15));
		const second = await markEmailRead(row.id);
		expect(second.ok).toBe(true);
		expect((await prisma.demoEmail.findUniqueOrThrow({ where: { id: row.id } })).readAt).toEqual(readAt);
	});

	it("markEmailRead on another demo's message is a no-op that answers like a mine already-read one", async () => {
		const row = await addEmail(theirs, "Theirs", new Date());
		const result = await markEmailRead(row.id);
		expect(result.ok).toBe(true);
		expect((await prisma.demoEmail.findUniqueOrThrow({ where: { id: row.id } })).readAt).toBeNull();
	});

	it.each(["", "not-an-id", "x".repeat(500)])("markEmailRead on %j changes nothing", async (id) => {
		const row = await addEmail(mine, "Keep", new Date());
		await markEmailRead(id);
		expect((await prisma.demoEmail.findUniqueOrThrow({ where: { id: row.id } })).readAt).toBeNull();
	});

	it("marks only the opened message", async () => {
		const a = await addEmail(mine, "A", new Date());
		const b = await addEmail(mine, "B", new Date());
		await markEmailRead(a.id);
		expect((await prisma.demoEmail.findUniqueOrThrow({ where: { id: b.id } })).readAt).toBeNull();
	});
});
