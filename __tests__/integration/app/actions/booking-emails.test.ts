import { beforeEach, describe, expect, it, vi } from "vitest";

const { auth, cookieSet, revalidatePath, logCalls } = vi.hoisted(() => ({
	auth: vi.fn(),
	cookieSet: vi.fn(),
	revalidatePath: vi.fn(),
	logCalls: [] as unknown[][],
}));
vi.mock("server-only", () => ({}));
vi.mock("@/auth", () => ({ auth }));
vi.mock("next-auth", () => ({ CredentialsSignin: class CredentialsSignin extends Error {} }));
vi.mock("next/cache", () => ({ revalidatePath }));
vi.mock("next/headers", () => ({ cookies: async () => ({ set: cookieSet }) }));
vi.mock("next/navigation", () => ({
	redirect: (to: string) => {
		throw new Error(`REDIRECT:${to}`);
	},
}));
vi.mock("@kithamm/logger", () => {
	const record = (...args: unknown[]) => void logCalls.push(args);
	return { createLogger: () => ({ info: record, warn: record, error: record, debug: record }) };
});

const { prisma } = await import("@/lib/prisma");
const { createDemoSession } = await import("@/lib/demo/create-demo-session");
const { bookSession, cancelBooking } = await import("@/app/actions/bookings");
const { mailer } = await import("@/lib/email/mailer");
const { bookingFlashMessage } = await import("@/lib/bookings/flash");
const { resetDatabase } = await import("../../../utils/db");

type Studio = { demoSessionId: string; ownerId: string; ownerEmail: string; biscuit: string; juniper: string };

async function makeStudio(ipHash: string): Promise<Studio> {
	const result = await createDemoSession(ipHash);
	if (result.status !== "created") throw new Error("expected created");
	const users = await prisma.user.findMany({ where: { demoSessionId: result.demoSessionId } });
	const owner = users.find((u) => u.role === "OWNER")!;
	const dogs = await prisma.dog.findMany({ where: { ownerUserId: owner.id }, orderBy: { createdAt: "asc" } });
	return { demoSessionId: result.demoSessionId, ownerId: owner.id, ownerEmail: owner.email, biscuit: dogs[0].id, juniper: dogs[1].id };
}

const signInAs = (studio: Studio) =>
	auth.mockResolvedValue({ user: { id: studio.ownerId, role: "OWNER", demoSessionId: studio.demoSessionId } });

function form(dogIds: string[]) {
	const data = new FormData();
	for (const id of dogIds) data.append("dog", id);
	return data;
}

const HOUR = 3_600_000;

async function openSession(studio: Studio, capacity = 6, startsInHours = 48) {
	// A weekly session, never the special: the special's emails name its title, not its class.
	const template = await prisma.classSession.findFirstOrThrow({
		where: { demoSessionId: studio.demoSessionId, weeklySlotId: { not: null }, classType: { slug: "senior-dog-gentle-stretch" } },
		orderBy: [{ startsAt: "desc" }, { id: "asc" }],
	});
	await prisma.booking.deleteMany({ where: { classSessionId: template.id } });
	return prisma.classSession.update({
		where: { id: template.id },
		data: {
			capacity,
			startsAt: new Date(Date.now() + startsInHours * HOUR),
			endsAt: new Date(Date.now() + (startsInHours + 1) * HOUR),
		},
		include: { classType: true, instructor: true },
	});
}

const inbox = (studio: Studio) => prisma.demoEmail.findMany({ where: { demoSessionId: studio.demoSessionId }, orderBy: { sentAt: "asc" } });

async function expectRedirect(promise: Promise<unknown>, to: string) {
	await expect(promise).rejects.toThrow(`REDIRECT:${to}`);
}

describe("booking emails against the database", () => {
	let studio: Studio;
	let other: Studio;

	beforeEach(async () => {
		vi.restoreAllMocks();
		vi.clearAllMocks();
		logCalls.length = 0;
		await resetDatabase();
		studio = await makeStudio("ip-1");
		other = await makeStudio("ip-2");
		signInAs(studio);
	});

	it("a booking adds a confirmation to the owner's demo inbox, addressed and worded as described", async () => {
		const session = await openSession(studio);
		await expectRedirect(bookSession(session.id, undefined, form([studio.biscuit, studio.juniper])), "/account");
		const [mail] = await inbox(studio);
		expect(await inbox(studio)).toHaveLength(1);
		expect(mail).toMatchObject({
			fromName: "Nama-Stay",
			fromAddress: "hello@nama-stay.example",
			toName: expect.stringMatching(/^Demo dog owner/),
			toAddress: studio.ownerEmail,
			readAt: null,
		});
		expect(mail.toAddress).toMatch(/@nama-stay\.demo$/);
		expect(mail.subject).toMatch(new RegExp(`^Booking confirmed: ${session.classType.name}, `));
		const body = mail.paragraphs.join("\n");
		expect(body).toContain("Biscuit and Juniper are booked into");
		expect(body).toContain(session.instructor.name);
		expect(body).toContain("until the session starts: ");
		expect(body).toMatch(/\/account/);
		expect(mail.signOff).toBe("Nama-Stay (a fictional studio)");
		expect(await inbox(other)).toHaveLength(0);
	});

	it("a cancellation adds an email naming every dog that was on the booking", async () => {
		const session = await openSession(studio);
		await expectRedirect(bookSession(session.id, undefined, form([studio.biscuit, studio.juniper])), "/account");
		const booking = await prisma.booking.findFirstOrThrow({ where: { ownerUserId: studio.ownerId } });
		await expectRedirect(cancelBooking(booking.id), "/account");
		const mails = await inbox(studio);
		expect(mails).toHaveLength(2);
		const cancel = mails[1];
		expect(cancel.subject).toMatch(new RegExp(`^Booking cancelled: ${session.classType.name}, `));
		expect(cancel.paragraphs[1]).toContain("Your booking for Biscuit and Juniper in ");
		expect(cancel.paragraphs[1]).toContain("has been cancelled.");
		expect(cancel.toAddress).toBe(studio.ownerEmail);
	});

	describe("refusals send nothing", () => {
		it("a full session", async () => {
			const session = await openSession(studio, 1);
			expect(await bookSession(session.id, undefined, form([studio.biscuit, studio.juniper]))).toMatchObject({ ok: false });
			expect(await prisma.booking.count({ where: { ownerUserId: studio.ownerId } })).toBe(0);
			expect(await inbox(studio)).toHaveLength(0);
		});
		it("a session that has started", async () => {
			const session = await openSession(studio);
			await prisma.classSession.update({ where: { id: session.id }, data: { startsAt: new Date(Date.now() - HOUR) } });
			expect(await bookSession(session.id, undefined, form([studio.biscuit]))).toMatchObject({ ok: false });
			expect(await inbox(studio)).toHaveLength(0);
		});
		it("no dogs chosen", async () => {
			const session = await openSession(studio);
			expect(await bookSession(session.id, undefined, form([]))).toMatchObject({ ok: false });
			expect(await inbox(studio)).toHaveLength(0);
		});
		it("another demo's dog", async () => {
			const session = await openSession(studio);
			expect(await bookSession(session.id, undefined, form([other.biscuit]))).toMatchObject({ ok: false });
			expect(await inbox(studio)).toHaveLength(0);
			expect(await inbox(other)).toHaveLength(0);
		});
		it("a missing session", async () => {
			expect(await bookSession("missing", undefined, form([studio.biscuit]))).toMatchObject({ ok: false });
			expect(await inbox(studio)).toHaveLength(0);
		});
		it("a second cancel of an already-cancelled booking", async () => {
			const session = await openSession(studio);
			await expectRedirect(bookSession(session.id, undefined, form([studio.biscuit])), "/account");
			const booking = await prisma.booking.findFirstOrThrow({ where: { ownerUserId: studio.ownerId } });
			await expectRedirect(cancelBooking(booking.id), "/account");
			await expectRedirect(cancelBooking(booking.id), "/account");
			expect(await inbox(studio)).toHaveLength(2);
		});
		it("a cancel of a session that has started, or of someone else's booking", async () => {
			const session = await openSession(studio);
			await expectRedirect(bookSession(session.id, undefined, form([studio.biscuit])), "/account");
			const booking = await prisma.booking.findFirstOrThrow({ where: { ownerUserId: studio.ownerId } });
			await prisma.classSession.update({ where: { id: session.id }, data: { startsAt: new Date(Date.now() - HOUR) } });
			await expectRedirect(cancelBooking(booking.id), "/account");
			expect(await prisma.booking.findUnique({ where: { id: booking.id } })).not.toBeNull();
			expect(await inbox(studio)).toHaveLength(1);
			signInAs(other);
			await expectRedirect(cancelBooking(booking.id), "/account");
			expect(await inbox(studio)).toHaveLength(1);
			expect(await inbox(other)).toHaveLength(0);
		});
	});

	describe("when the mailer fails", () => {
		it.each([
			[
				"throws",
				() =>
					vi.spyOn(mailer, "send").mockImplementation(() => {
						throw new Error("SECRET-SUBJECT smtp down");
					}),
			],
			["rejects", () => vi.spyOn(mailer, "send").mockRejectedValue(new Error("SECRET-SUBJECT smtp down"))],
		])("the booking still commits and redirects with the normal flash when send %s", async (_name, arrange) => {
			arrange();
			const session = await openSession(studio);
			await expectRedirect(bookSession(session.id, undefined, form([studio.biscuit])), "/account");
			expect(await prisma.booking.count({ where: { ownerUserId: studio.ownerId } })).toBe(1);
			expect(bookingFlashMessage(cookieSet.mock.calls[0][1])).toMatchObject({ title: "Booking confirmed." });
			expect(await inbox(studio)).toHaveLength(0);
		});

		it("the cancellation still commits and redirects with the normal flash", async () => {
			const session = await openSession(studio);
			await expectRedirect(bookSession(session.id, undefined, form([studio.biscuit])), "/account");
			const booking = await prisma.booking.findFirstOrThrow({ where: { ownerUserId: studio.ownerId } });
			vi.spyOn(mailer, "send").mockRejectedValue(new Error("smtp down"));
			cookieSet.mockClear();
			await expectRedirect(cancelBooking(booking.id), "/account");
			expect(await prisma.booking.findUnique({ where: { id: booking.id } })).toBeNull();
			expect(bookingFlashMessage(cookieSet.mock.calls[0][1])).toMatchObject({ title: "Booking cancelled." });
		});

		it("logs ids only: no subject, body, address, dog or class name", async () => {
			vi.spyOn(mailer, "send").mockRejectedValue(new Error("smtp down"));
			const session = await openSession(studio);
			await expectRedirect(bookSession(session.id, undefined, form([studio.biscuit, studio.juniper])), "/account");
			const booking = await prisma.booking.findFirstOrThrow({ where: { ownerUserId: studio.ownerId } });
			await expectRedirect(cancelBooking(booking.id), "/account");
			expect(logCalls.some((call) => String(call[0]).includes("Failed to send an email"))).toBe(true);
			const logged = JSON.stringify(logCalls, (_key, value) => (value instanceof Error ? { message: value.message } : value));
			for (const forbidden of [
				"Biscuit",
				"Juniper",
				session.classType.name,
				session.instructor.name,
				studio.ownerEmail,
				"Booking confirmed",
				"Booking cancelled",
				"@nama-stay",
				"Hello,",
			])
				expect(logged).not.toContain(forbidden);
		});
	});

	it("never logs email text on a successful send", async () => {
		const session = await openSession(studio);
		await expectRedirect(bookSession(session.id, undefined, form([studio.biscuit])), "/account");
		const logged = JSON.stringify(logCalls);
		for (const forbidden of ["Biscuit", session.classType.name, studio.ownerEmail, "Booking confirmed"])
			expect(logged).not.toContain(forbidden);
	});
});
