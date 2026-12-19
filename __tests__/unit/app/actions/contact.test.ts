import { beforeEach, describe, expect, it, vi } from "vitest";

const { auth, claimContactSend, send, revalidatePath, logCalls } = vi.hoisted(() => ({
	auth: vi.fn(),
	claimContactSend: vi.fn(),
	send: vi.fn(),
	revalidatePath: vi.fn(),
	logCalls: [] as unknown[][],
}));
vi.mock("server-only", () => ({}));
vi.mock("@/auth", () => ({ auth }));
vi.mock("next/cache", () => ({ revalidatePath }));
vi.mock("next/headers", () => ({ headers: async () => new Headers({ "x-real-ip": "203.0.113.9" }) }));
vi.mock("@/lib/auth/login-throttle", () => ({ claimContactSend }));
vi.mock("@/lib/email/mailer", () => ({ mailer: { send } }));
vi.mock("@kithamm/logger", () => {
	const record = (...args: unknown[]) => void logCalls.push(args);
	return { createLogger: () => ({ info: record, warn: record, error: record, debug: record }) };
});

const { sendContactMessage } = await import("@/app/actions/contact");

const signIn = (role: "OWNER" | "ADMIN" = "OWNER") => auth.mockResolvedValue({ user: { id: "u1", role, demoSessionId: "demo-1" } });
function form(values: Record<string, string> = {}) {
	const data = new FormData();
	const all = { name: "Ada Lovelace", email: "ada@example.com", message: "Hello studio,\n\nmy dog is nervous.", ...values };
	for (const [key, value] of Object.entries(all)) data.set(key, value);
	return data;
}
const FAILED = "We could not send your message. Nothing was sent. Try again.";

describe("sendContactMessage", () => {
	beforeEach(() => {
		vi.stubEnv("AUTH_SECRET", "test-secret");
		vi.clearAllMocks();
		logCalls.length = 0;
		signIn();
		claimContactSend.mockResolvedValue(true);
		send.mockResolvedValue(undefined);
	});

	it("refuses a signed-out visitor before touching the throttle or the mailer", async () => {
		auth.mockResolvedValue(null);
		expect(await sendContactMessage(undefined, form())).toMatchObject({ ok: false, code: "NOT_AUTHORIZED" });
		expect(claimContactSend).not.toHaveBeenCalled();
		expect(send).not.toHaveBeenCalled();
	});

	it("refuses an expired demo", async () => {
		auth.mockResolvedValue({ demoExpired: true });
		expect(await sendContactMessage(undefined, form())).toMatchObject({ ok: false, code: "EXPIRED" });
		expect(claimContactSend).not.toHaveBeenCalled();
		expect(send).not.toHaveBeenCalled();
	});

	it.each(["OWNER", "ADMIN"] as const)("lets the %s send", async (role) => {
		signIn(role);
		expect(await sendContactMessage(undefined, form())).toMatchObject({ ok: true });
		expect(send).toHaveBeenCalledTimes(2);
	});

	it("returns field errors without counting or sending when invalid", async () => {
		const result = await sendContactMessage(undefined, form({ name: " ", email: "nope", message: "short" }));
		expect(result).toMatchObject({
			ok: false,
			code: "VALIDATION",
			fields: {
				name: "Enter your name.",
				email: "Enter an email address in the form name@example.com.",
				message: "Write a message of at least 10 characters.",
			},
		});
		expect(claimContactSend).not.toHaveBeenCalled();
		expect(send).not.toHaveBeenCalled();
	});

	it("sends the studio copy then the auto-reply, to the right people, in the session's demo", async () => {
		const result = await sendContactMessage(undefined, form({ name: "  Ada  ", demoSessionId: "someone-else" }));
		expect(result).toMatchObject({ ok: true, payload: { name: "Ada", email: "ada@example.com" } });
		expect(claimContactSend).toHaveBeenCalledWith("demo-1", expect.any(String));
		expect(send).toHaveBeenCalledTimes(2);
		const [studio, studioScope] = send.mock.calls[0];
		expect(studio).toMatchObject({
			from: { name: "Ada", address: "ada@example.com" },
			to: { name: "Nama-Stay", address: "hello@nama-stay.example" },
			subject: "Contact form: Hello studio, my dog is nervous.",
		});
		expect(studioScope).toEqual({ demoSessionId: "demo-1" });
		const [reply, replyScope] = send.mock.calls[1];
		expect(reply).toMatchObject({
			from: { name: "Nama-Stay", address: "hello@nama-stay.example" },
			to: { name: "Ada", address: "ada@example.com" },
			subject: "We got your message",
		});
		expect(replyScope).toEqual({ demoSessionId: "demo-1" });
		expect(revalidatePath).toHaveBeenCalledWith("/inbox");
	});

	it("returns a rate-limit error and sends nothing when refused", async () => {
		claimContactSend.mockResolvedValue(false);
		expect(await sendContactMessage(undefined, form())).toMatchObject({
			ok: false,
			message: "You have sent several messages in a short time. Try again in 15 minutes.",
		});
		expect(send).not.toHaveBeenCalled();
	});

	it("returns the failure message when the throttle check throws", async () => {
		claimContactSend.mockRejectedValue(new Error("db down"));
		expect(await sendContactMessage(undefined, form())).toMatchObject({ ok: false, message: FAILED });
		expect(send).not.toHaveBeenCalled();
	});

	it("returns success but sends nothing for a filled honeypot, after counting it", async () => {
		const result = await sendContactMessage(undefined, form({ company_website: "http://spam.example" }));
		expect(result).toMatchObject({ ok: true, payload: { name: "Ada Lovelace", email: "ada@example.com" } });
		expect(claimContactSend).toHaveBeenCalledTimes(1);
		expect(send).not.toHaveBeenCalled();
	});

	it("does not treat a whitespace honeypot as a bot", async () => {
		await sendContactMessage(undefined, form({ company_website: "   " }));
		expect(send).toHaveBeenCalledTimes(2);
	});

	it("tells the visitor when the studio copy fails and sends no auto-reply", async () => {
		send.mockRejectedValueOnce(new Error("smtp down"));
		expect(await sendContactMessage(undefined, form())).toMatchObject({ ok: false, message: FAILED });
		expect(send).toHaveBeenCalledTimes(1);
	});

	it("still succeeds when only the auto-reply fails", async () => {
		send.mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error("smtp down"));
		expect(await sendContactMessage(undefined, form())).toMatchObject({ ok: true });
		expect(send).toHaveBeenCalledTimes(2);
	});

	it("never logs the name, email or message", async () => {
		send.mockRejectedValueOnce(new Error("smtp down"));
		await sendContactMessage(undefined, form({ company_website: "" }));
		await sendContactMessage(undefined, form({ company_website: "spam-marker" }));
		await sendContactMessage(undefined, form({ name: "", message: "private words here" }));
		claimContactSend.mockRejectedValueOnce(new Error("db down"));
		await sendContactMessage(undefined, form());
		const logged = JSON.stringify(logCalls, (_k, v) => (v instanceof Error ? v.message : v));
		for (const secret of ["Ada Lovelace", "ada@example.com", "nervous", "private words", "spam-marker"]) {
			expect(logged).not.toContain(secret);
		}
		expect(logCalls.length).toBeGreaterThan(0);
	});
});
