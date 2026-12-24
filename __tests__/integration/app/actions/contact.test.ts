import { beforeEach, describe, expect, it, vi } from "vitest";

const { auth, revalidatePath, logCalls, requestHeaders } = vi.hoisted(() => ({
	auth: vi.fn(),
	revalidatePath: vi.fn(),
	logCalls: [] as unknown[][],
	requestHeaders: { ip: "203.0.113.1" },
}));
vi.mock("server-only", () => ({}));
vi.mock("@/auth", () => ({ auth }));
vi.mock("next-auth", () => ({ CredentialsSignin: class CredentialsSignin extends Error {} }));
vi.mock("next/cache", () => ({ revalidatePath }));
vi.mock("next/headers", () => ({ headers: async () => new Headers({ "x-real-ip": requestHeaders.ip }) }));
vi.mock("@kithamm/logger", () => {
	const record = (...args: unknown[]) => void logCalls.push(args);
	return { createLogger: () => ({ info: record, warn: record, error: record, debug: record }) };
});

const { prisma } = await import("@/lib/prisma");
const { sendContactMessage } = await import("@/app/actions/contact");
const { mailer } = await import("@/lib/email/mailer");
const { THROTTLE_WINDOW_MS } = await import("@/lib/auth/login-throttle");
const { createDemoPair, resetDatabase } = await import("../../../utils/db");

type Demo = Awaited<ReturnType<typeof createDemoPair>>;

const signInAs = (demo: Demo, role: "owner" | "admin" = "owner") =>
	auth.mockResolvedValue({ user: { id: demo[role].id, role: role.toUpperCase(), demoSessionId: demo.demoSession.id } });

function form(values: Record<string, string> = {}) {
	const data = new FormData();
	const all = { name: "Ada Lovelace", email: "ada@example.com", message: "Hello studio,\n\nmy dog is <b>nervous</b>.", ...values };
	for (const [key, value] of Object.entries(all)) data.set(key, value);
	return data;
}
const send = (values?: Record<string, string>) => sendContactMessage(undefined, form(values));
// Oldest first. Two sends can share a sentAt millisecond, so the id, which rises with each insert, settles the order.
const inbox = (demo: Demo) =>
	prisma.demoEmail.findMany({ where: { demoSessionId: demo.demoSession.id }, orderBy: [{ sentAt: "asc" }, { id: "asc" }] });
const throttleRows = () => prisma.loginAttempt.findMany({ where: { kind: "CONTACT_SEND" } });
const LIMIT_MESSAGE = "You have sent several messages in a short time. Try again in 15 minutes.";

describe("contact form against the database", () => {
	let demo: Demo;
	let other: Demo;

	beforeEach(async () => {
		vi.restoreAllMocks();
		vi.clearAllMocks();
		logCalls.length = 0;
		requestHeaders.ip = "203.0.113.1";
		await resetDatabase();
		demo = await createDemoPair();
		other = await createDemoPair();
		signInAs(demo);
	});

	it("adds the studio copy and then the auto-reply, both unread, in the sender's inbox only", async () => {
		expect(await send()).toMatchObject({ ok: true, payload: { name: "Ada Lovelace", email: "ada@example.com" } });
		const [studio, reply, ...rest] = await inbox(demo);
		expect(rest).toHaveLength(0);
		expect(studio).toMatchObject({
			fromName: "Ada Lovelace",
			fromAddress: "ada@example.com",
			toName: "Nama-Stay",
			toAddress: "hello@nama-stay.example",
			subject: "Contact form: Hello studio, my dog is <b>nervous</b>.",
			readAt: null,
			signOff: "Sent by the Nama-Stay contact form",
		});
		expect(studio.paragraphs).toEqual(["New message from the contact form.", "Hello studio,", "my dog is <b>nervous</b>."]);
		expect(reply).toMatchObject({
			fromName: "Nama-Stay",
			fromAddress: "hello@nama-stay.example",
			toName: "Ada Lovelace",
			toAddress: "ada@example.com",
			subject: "We got your message",
			readAt: null,
			signOff: "Nama-Stay (a fictional studio)",
		});
		expect(reply.paragraphs[0]).toBe("Hello Ada Lovelace,");
		expect(reply.paragraphs.slice(3)).toEqual(["Your message:", "Hello studio,", "my dog is <b>nervous</b>."]);
		expect(reply.sentAt.getTime()).toBeGreaterThanOrEqual(studio.sentAt.getTime());
		expect(await inbox(other)).toHaveLength(0);
		expect(await throttleRows()).toHaveLength(1);
	});

	it("truncates the subject at 48 characters with an ellipsis", async () => {
		await send({ message: "x".repeat(60) });
		expect((await inbox(demo))[0].subject).toBe(`Contact form: ${"x".repeat(48)}…`);
	});

	it("lets the admin login send into the same demo inbox", async () => {
		signInAs(demo, "admin");
		expect(await send()).toMatchObject({ ok: true });
		expect(await inbox(demo)).toHaveLength(2);
	});

	it("ignores a demoSessionId in the form data", async () => {
		await send({ demoSessionId: other.demoSession.id });
		expect(await inbox(demo)).toHaveLength(2);
		expect(await inbox(other)).toHaveLength(0);
	});

	it("saves nothing for a signed-out visitor or an expired demo", async () => {
		auth.mockResolvedValue(null);
		expect(await send()).toMatchObject({ ok: false, code: "NOT_AUTHORIZED" });
		auth.mockResolvedValue({ demoExpired: true });
		expect(await send()).toMatchObject({ ok: false, code: "EXPIRED" });
		expect(await prisma.demoEmail.count()).toBe(0);
		expect(await prisma.loginAttempt.count()).toBe(0);
	});

	it("saves nothing and records no throttle row when validation fails", async () => {
		expect(await send({ message: "short" })).toMatchObject({ ok: false, code: "VALIDATION" });
		expect(await prisma.demoEmail.count()).toBe(0);
		expect(await prisma.loginAttempt.count()).toBe(0);
	});

	it("refuses the sixth valid send in 15 minutes, adding no inbox row and no throttle row", async () => {
		for (let i = 0; i < 5; i++) expect(await send()).toMatchObject({ ok: true });
		expect(await inbox(demo)).toHaveLength(10);
		expect(await send()).toMatchObject({ ok: false, message: LIMIT_MESSAGE });
		expect(await inbox(demo)).toHaveLength(10);
		expect(await throttleRows()).toHaveLength(5);
	});

	it("does not count an invalid send toward the limit", async () => {
		for (let i = 0; i < 6; i++) await send({ name: "" });
		for (let i = 0; i < 5; i++) expect(await send()).toMatchObject({ ok: true });
	});

	it("limits per IP across two demo sessions", async () => {
		for (let i = 0; i < 5; i++) expect(await send()).toMatchObject({ ok: true });
		signInAs(other);
		expect(await send()).toMatchObject({ ok: false, message: LIMIT_MESSAGE });
		expect(await inbox(other)).toHaveLength(0);
		requestHeaders.ip = "198.51.100.7";
		expect(await send()).toMatchObject({ ok: true });
	});

	it("limits per demo session across IPs", async () => {
		for (let i = 0; i < 5; i++) {
			requestHeaders.ip = `198.51.100.${i + 1}`;
			expect(await send()).toMatchObject({ ok: true });
		}
		requestHeaders.ip = "198.51.100.200";
		expect(await send()).toMatchObject({ ok: false, message: LIMIT_MESSAGE });
	});

	it("ignores rows older than 15 minutes and prunes them on the next write", async () => {
		const old = new Date(Date.now() - THROTTLE_WINDOW_MS - 60_000);
		for (let i = 0; i < 5; i++) {
			await prisma.loginAttempt.create({
				data: { kind: "CONTACT_SEND", demoSessionId: demo.demoSession.id, ipHash: "old-ip", createdAt: old },
			});
		}
		expect(await send()).toMatchObject({ ok: true });
		const rows = await throttleRows();
		expect(rows).toHaveLength(1);
		expect(rows[0].demoSessionId).toBe(demo.demoSession.id);
	});

	it("records at most 5 and sends at most 5 when 8 sends arrive at once", async () => {
		const results = await Promise.all(Array.from({ length: 8 }, () => send()));
		expect(results.filter((r) => r.ok)).toHaveLength(5);
		expect(await throttleRows()).toHaveLength(5);
		expect(await inbox(demo)).toHaveLength(10);
	});

	it("returns success for a filled honeypot, saves nothing and counts one throttle row", async () => {
		expect(await send({ company_website: "http://spam.example" })).toMatchObject({
			ok: true,
			payload: { name: "Ada Lovelace", email: "ada@example.com" },
		});
		expect(await prisma.demoEmail.count()).toBe(0);
		expect(await throttleRows()).toHaveLength(1);
		const logged = JSON.stringify(logCalls);
		for (const secret of ["Ada Lovelace", "ada@example.com", "nervous", "spam.example"]) expect(logged).not.toContain(secret);
	});

	it("treats a whitespace-only honeypot as empty", async () => {
		await send({ company_website: "  " });
		expect(await inbox(demo)).toHaveLength(2);
	});

	it("tells the visitor and sends no auto-reply when the studio copy fails", async () => {
		vi.spyOn(mailer, "send").mockRejectedValue(new Error("boom"));
		expect(await send()).toMatchObject({ ok: false, message: "We could not send your message. Nothing was sent. Try again." });
		expect(mailer.send).toHaveBeenCalledTimes(1);
		expect(await prisma.demoEmail.count()).toBe(0);
		expect(JSON.stringify(logCalls, (_k, v) => (v instanceof Error ? v.message : v))).not.toContain("ada@example.com");
	});

	it("still succeeds, with the studio copy standing, when the auto-reply fails", async () => {
		const real = mailer.send.bind(mailer);
		vi.spyOn(mailer, "send").mockImplementationOnce(real).mockRejectedValueOnce(new Error("boom"));
		expect(await send()).toMatchObject({ ok: true });
		const mails = await inbox(demo);
		expect(mails).toHaveLength(1);
		expect(mails[0].subject).toMatch(/^Contact form: /);
	});
});
