import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { send, findFirst, warn, info, error } = vi.hoisted(() => ({
	send: vi.fn(),
	findFirst: vi.fn(),
	warn: vi.fn(),
	info: vi.fn(),
	error: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("@kithamm/logger", () => ({ createLogger: () => ({ warn, info, error }) }));
vi.mock("@/lib/email/mailer", () => ({ mailer: { send } }));
vi.mock("@/lib/prisma", () => ({ prisma: { user: { findFirst } } }));

const { sendOwnerEmail } = await import("@/lib/email/send-owner-email");

const scope = { demoSessionId: "d1", ownerUserId: "u1" };
const content = { subject: "S", paragraphs: ["P"], signOff: "Bye" } as never;

describe("sendOwnerEmail", () => {
	beforeEach(() => {
		vi.clearAllMocks();
		vi.useFakeTimers();
		findFirst.mockResolvedValue({ name: "Owner", email: "o@nama-stay.demo" });
	});
	afterEach(() => vi.useRealTimers());

	it("resolves and logs success when the mailer is quick", async () => {
		send.mockResolvedValue(undefined);
		await sendOwnerEmail(scope, content, { bookingId: "b1" });
		expect(info).toHaveBeenCalled();
		expect(error).not.toHaveBeenCalled();
	});

	it("stops waiting after 5 seconds, logs a failure and does not throw", async () => {
		send.mockReturnValue(new Promise(() => {}));
		let done = false;
		const run = sendOwnerEmail(scope, content, { bookingId: "b1" }).then(() => (done = true));
		await vi.advanceTimersByTimeAsync(4_900);
		expect(done).toBe(false);
		await vi.advanceTimersByTimeAsync(200);
		await run;
		expect(done).toBe(true);
		expect(error).toHaveBeenCalledTimes(1);
		expect(info).not.toHaveBeenCalled();
	});

	it("logs and does not throw when the mailer rejects", async () => {
		send.mockRejectedValue(new Error("boom"));
		await expect(sendOwnerEmail(scope, content, {})).resolves.toBeUndefined();
		expect(error).toHaveBeenCalledTimes(1);
	});
});
