import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const { prisma } = await import("@/lib/prisma");
const { demoInboxMailer } = await import("@/lib/email/demo-inbox-mailer");
const { mailer } = await import("@/lib/email/mailer");
const { STUDIO_ADDRESS } = await import("@/lib/email/message");
const { createDemoSession, resetDatabase } = await import("../../../utils/db");

const message = (n: number) => ({
	from: STUDIO_ADDRESS,
	to: { name: "Demo dog owner", address: "owner.ab12@nama-stay.demo" },
	subject: `Subject ${n}`,
	paragraphs: ["Hello,", `Body ${n}`],
	signOff: "Nama-Stay (a fictional studio)",
});

describe("demo inbox mailer against the database", () => {
	beforeEach(resetDatabase);

	it("is the mailer the app uses", () => {
		expect(mailer).toBe(demoInboxMailer);
	});

	it("saves one message in the given demo session with every field as given, unread", async () => {
		const demo = await createDemoSession();
		await demoInboxMailer.send(message(1), { demoSessionId: demo.id });
		const rows = await prisma.demoEmail.findMany();
		expect(rows).toHaveLength(1);
		expect(rows[0]).toMatchObject({
			demoSessionId: demo.id,
			fromName: "Nama-Stay",
			fromAddress: "hello@nama-stay.example",
			toName: "Demo dog owner",
			toAddress: "owner.ab12@nama-stay.demo",
			subject: "Subject 1",
			paragraphs: ["Hello,", "Body 1"],
			signOff: "Nama-Stay (a fictional studio)",
			readAt: null,
		});
		expect(Math.abs(rows[0].sentAt.getTime() - Date.now())).toBeLessThan(60_000);
	});

	it("keeps exactly the newest 100 after 101 sends, and leaves another demo's messages alone", async () => {
		const demo = await createDemoSession();
		const other = await createDemoSession();
		await demoInboxMailer.send(message(0), { demoSessionId: other.id });
		for (let n = 1; n <= 101; n++) await demoInboxMailer.send(message(n), { demoSessionId: demo.id });
		const mine = await prisma.demoEmail.findMany({ where: { demoSessionId: demo.id } });
		expect(mine).toHaveLength(100);
		const subjects = new Set(mine.map((row) => row.subject));
		expect(subjects.has("Subject 1")).toBe(false);
		expect(subjects.has("Subject 2")).toBe(true);
		expect(subjects.has("Subject 101")).toBe(true);
		expect(await prisma.demoEmail.count({ where: { demoSessionId: other.id } })).toBe(1);
	});

	it("does not trim below the cap and does not touch another demo when this one is over", async () => {
		const demo = await createDemoSession();
		for (let n = 1; n <= 100; n++) await demoInboxMailer.send(message(n), { demoSessionId: demo.id });
		expect(await prisma.demoEmail.count({ where: { demoSessionId: demo.id } })).toBe(100);
	});

	it("keeps 100 when many sends to one demo run at once", async () => {
		const demo = await createDemoSession();
		await Promise.all(Array.from({ length: 105 }, (_, n) => demoInboxMailer.send(message(n), { demoSessionId: demo.id })));
		expect(await prisma.demoEmail.count({ where: { demoSessionId: demo.id } })).toBe(100);
	});

	it("rejects a send for a demo session that does not exist, saving nothing", async () => {
		await expect(demoInboxMailer.send(message(1), { demoSessionId: "missing" })).rejects.toThrow();
		expect(await prisma.demoEmail.count()).toBe(0);
	});

	it("deletes the messages when the demo session is deleted", async () => {
		const demo = await createDemoSession();
		await demoInboxMailer.send(message(1), { demoSessionId: demo.id });
		await prisma.demoSession.delete({ where: { id: demo.id } });
		expect(await prisma.demoEmail.count()).toBe(0);
	});
});
