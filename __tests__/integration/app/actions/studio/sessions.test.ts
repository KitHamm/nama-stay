import { AsyncLocalStorage } from "node:async_hooks";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { auth, revalidatePath, logCalls } = vi.hoisted(() => ({
	auth: vi.fn(),
	revalidatePath: vi.fn(),
	logCalls: [] as unknown[][],
}));
vi.mock("server-only", () => ({}));
vi.mock("@/auth", () => ({ auth }));
vi.mock("next-auth", () => ({ CredentialsSignin: class CredentialsSignin extends Error {} }));
vi.mock("next/cache", () => ({ revalidatePath }));
vi.mock("next/headers", () => ({ cookies: async () => ({ set: vi.fn() }) }));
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
const { cancelSession } = await import("@/app/actions/studio/sessions");
const { bookSession } = await import("@/app/actions/bookings");
const { joinWaitlist } = await import("@/app/actions/waitlist");
const { lockSessions } = await import("@/lib/bookings/session-locks");
const { mailer } = await import("@/lib/email/mailer");
const { resetDatabase } = await import("../../../../utils/db");
const { NOW, bookDogs, formData, sessionFor } = await import("../../../../utils/studio");
const { addEntry, addOwnerDog, at, entriesOf, inbox, makeSession, makeWaitlistStudio } = await import("../../../../utils/waitlist");
type Studio = Awaited<ReturnType<typeof makeWaitlistStudio>>;

const DONE = { ok: true, message: "Session cancelled." };
const ALREADY = { ok: false, code: "CONFLICT", message: "This session was already cancelled." };
const STARTED = { ok: false, code: "CONFLICT", message: "This session has already started, so it can't be cancelled." };
const LIMIT = { ok: false, code: "CONFLICT", message: "This demo has reached its limit of cancelled sessions." };
const GONE = { ok: false, code: "NOT_FOUND", message: "This session is no longer on the timetable." };

/** Books owner-login dogs into a session as one booking. */
async function bookOwner(studio: Studio, sessionId: string, dogIds: string[]) {
	const booking = await prisma.booking.create({
		data: { demoSessionId: studio.demoSessionId, classSessionId: sessionId, ownerUserId: studio.ownerId },
	});
	await prisma.bookingDog.createMany({
		data: dogIds.map((dogId) => ({ demoSessionId: studio.demoSessionId, bookingId: booking.id, classSessionId: sessionId, dogId })),
	});
	return booking;
}

const row = (id: string) => prisma.classSession.findUniqueOrThrow({ where: { id } });
const rowsOf = async (sessionId: string) => ({
	bookings: await prisma.booking.findMany({ where: { classSessionId: sessionId }, orderBy: { id: "asc" } }),
	dogs: await prisma.bookingDog.findMany({ where: { classSessionId: sessionId }, orderBy: { id: "asc" } }),
});
const cancelledCount = (studio: Studio) =>
	prisma.classSession.count({ where: { demoSessionId: studio.demoSessionId, cancelledAt: { not: null } } });

/** A third owner dog, listed after Biscuit and Juniper. */
async function laterDog(studio: Studio, name: string, order = 1) {
	const dog = await addOwnerDog(studio, name);
	await prisma.dog.update({ where: { id: dog.id }, data: { createdAt: at(order) } });
	return dog.id;
}

/** `count` extra cancelled sessions for the demo, far from any real one. */
async function fillCancelled(studio: Studio, count: number) {
	const template = await prisma.classSession.findFirstOrThrow({
		where: { demoSessionId: studio.demoSessionId, weeklySlotId: { not: null } },
	});
	await prisma.classSession.createMany({
		data: Array.from({ length: count }, (_, i) => ({
			demoSessionId: studio.demoSessionId,
			weeklySlotId: template.weeklySlotId,
			classTypeId: template.classTypeId,
			instructorId: template.instructorId,
			startsAt: at(2000 + i * 2),
			endsAt: at(2001 + i * 2),
			capacity: 6,
			cancelledAt: NOW,
		})),
	});
}

/** Runs `run` while another transaction holds the session's lock. `whileHeld` runs before the lock is released. */
async function whileSessionLocked<T>(
	studio: Studio,
	sessionId: string,
	run: () => Promise<T>,
	whileHeld: (tx: Parameters<Parameters<typeof prisma.$transaction>[0]>[0]) => Promise<void>,
) {
	let settled = false;
	let pending!: Promise<T>;
	await prisma.$transaction(async (tx) => {
		await lockSessions(tx, studio.demoSessionId, [sessionId]);
		pending = run().finally(() => {
			settled = true;
		});
		await new Promise((resolve) => setTimeout(resolve, 300));
		expect(settled, "the cancel waits for the session lock").toBe(false);
		await whileHeld(tx);
	});
	return pending;
}

describe("cancelSession against the database", () => {
	let studio: Studio;
	let other: Studio;

	beforeEach(async () => {
		vi.restoreAllMocks();
		vi.clearAllMocks();
		logCalls.length = 0;
		await resetDatabase();
		vi.useFakeTimers({ toFake: ["Date"] });
		vi.setSystemTime(NOW);
		studio = await makeWaitlistStudio("ip-1");
		other = await makeWaitlistStudio("ip-2");
		auth.mockResolvedValue(sessionFor(studio, "ADMIN"));
	});
	afterEach(() => vi.useRealTimers());

	describe("authorization", () => {
		const callers: [string, () => unknown, string][] = [
			["a signed-out visitor", () => null, "NOT_AUTHORIZED"],
			["the demo's owner", () => sessionFor(studio, "OWNER"), "FORBIDDEN"],
			["an expired demo", () => ({ demoExpired: true }), "EXPIRED"],
		];

		it.each(callers)("refuses %s before any database work", async (_who, caller, code) => {
			const session = await makeSession(studio);
			await addEntry(studio, session.id, studio.biscuit);
			auth.mockResolvedValue(caller());
			const transaction = vi.spyOn(prisma, "$transaction");

			expect(await cancelSession(session.id)).toMatchObject({ ok: false, code });

			expect(transaction).not.toHaveBeenCalled();
			expect((await row(session.id)).cancelledAt).toBeNull();
			expect(await entriesOf(session.id)).toHaveLength(1);
			expect(revalidatePath).not.toHaveBeenCalled();
			expect(await inbox(studio)).toEqual([]);
		});

		it("treats another demo's session as missing and leaves it alone", async () => {
			const session = await makeSession(studio);
			await bookOwner(studio, session.id, [studio.biscuit]);
			await addEntry(studio, session.id, studio.juniper);
			auth.mockResolvedValue(sessionFor(other, "ADMIN"));

			expect(await cancelSession(session.id)).toMatchObject(GONE);

			expect((await row(session.id)).cancelledAt).toBeNull();
			expect(await entriesOf(session.id)).toHaveLength(1);
			expect(await inbox(studio)).toEqual([]);
			expect(await inbox(other)).toEqual([]);
		});

		it.each([
			["an unknown id", "nope"],
			["an empty string", ""],
			["an over-long string", "x".repeat(200)],
			["not a string", 5 as unknown as string],
		])("answers %s as missing", async (_label, id) => {
			expect(await cancelSession(id)).toMatchObject(GONE);
			expect(await cancelledCount(studio)).toBe(0);
		});
	});

	describe("what a cancel writes", () => {
		it("sets the cancelled time, keeps every booking and dog row, and deletes waiting and held places", async () => {
			const session = await makeSession(studio, { capacity: 4 });
			await bookOwner(studio, session.id, [studio.biscuit]);
			await bookDogs(studio, session.id, 2);
			await addEntry(studio, session.id, studio.juniper, { until: at(2) });
			const mochi = await laterDog(studio, "Mochi");
			await addEntry(studio, session.id, mochi);
			const before = await rowsOf(session.id);

			expect(await cancelSession(session.id)).toMatchObject(DONE);

			expect((await row(session.id)).cancelledAt).toEqual(NOW);
			expect(await rowsOf(session.id)).toEqual(before);
			expect(await entriesOf(session.id)).toEqual([]);
			const { capacity, startsAt, endsAt, instructorId, classTypeId } = await row(session.id);
			expect({ capacity, startsAt, endsAt, instructorId, classTypeId }).toEqual({
				capacity: 4,
				startsAt: session.startsAt,
				endsAt: session.endsAt,
				instructorId: session.instructorId,
				classTypeId: session.classTypeId,
			});
			expect(revalidatePath).toHaveBeenCalledWith("/admin");
			expect(revalidatePath).toHaveBeenCalledWith(`/admin/sessions/${session.id}`);
			expect(revalidatePath).toHaveBeenCalledWith("/timetable");
			expect(revalidatePath).toHaveBeenCalledWith("/account");
			expect(revalidatePath).toHaveBeenCalledWith(`/book/${session.id}`);
		});

		it("offers nothing on: a full session with a line gets no held spot and sends only the cancel email", async () => {
			const session = await makeSession(studio, { capacity: 1 });
			await bookDogs(studio, session.id, 1);
			await addEntry(studio, session.id, studio.biscuit);
			await addEntry(studio, session.id, studio.juniper);

			expect(await cancelSession(session.id)).toMatchObject(DONE);

			expect(await entriesOf(session.id)).toEqual([]);
			const mail = await inbox(studio);
			expect(mail).toHaveLength(1);
			expect(mail[0].subject).toMatch(/^Session cancelled: /);
		});

		it("cancels an empty session", async () => {
			const session = await makeSession(studio);
			expect(await cancelSession(session.id)).toMatchObject(DONE);
			expect((await row(session.id)).cancelledAt).toEqual(NOW);
			expect(await inbox(studio)).toEqual([]);
		});

		it("cancels a session kept from an archived slot", async () => {
			const session = await makeSession(studio);
			await prisma.weeklySlot.update({ where: { id: session.weeklySlotId! }, data: { archivedAt: NOW } });
			expect(await cancelSession(session.id)).toMatchObject(DONE);
			expect((await row(session.id)).cancelledAt).toEqual(NOW);
		});

		it("logs ids only, never a dog's or owner's name", async () => {
			const session = await makeSession(studio);
			await bookOwner(studio, session.id, [studio.biscuit]);
			await cancelSession(session.id);
			await cancelSession(session.id);
			const logged = JSON.stringify(logCalls);
			expect(logged).toContain(session.id);
			expect(logged).not.toMatch(/Biscuit|Demo dog owner/);
		});
	});

	describe("refusals change nothing", () => {
		it.each([
			["that started an hour ago", -1],
			["starting this very moment", 0],
		])("refuses a session %s", async (_label, startsInHours) => {
			const session = await makeSession(studio, { startsInHours });
			await bookOwner(studio, session.id, [studio.biscuit]);
			await addEntry(studio, session.id, studio.juniper);

			expect(await cancelSession(session.id)).toMatchObject(STARTED);

			expect((await row(session.id)).cancelledAt).toBeNull();
			expect(await entriesOf(session.id)).toHaveLength(1);
			expect(await inbox(studio)).toEqual([]);
		});

		it("refuses a second cancel with no second email, keeping the first cancelled time", async () => {
			const session = await makeSession(studio);
			await bookOwner(studio, session.id, [studio.biscuit]);
			expect(await cancelSession(session.id)).toMatchObject(DONE);
			vi.setSystemTime(at(1));

			expect(await cancelSession(session.id)).toMatchObject(ALREADY);

			expect((await row(session.id)).cancelledAt).toEqual(NOW);
			expect(await inbox(studio)).toHaveLength(1);
		});

		it("says already cancelled, not started, once a cancelled session's time has passed", async () => {
			const session = await makeSession(studio, { startsInHours: 1 });
			expect(await cancelSession(session.id)).toMatchObject(DONE);
			vi.setSystemTime(at(2));
			expect(await cancelSession(session.id)).toMatchObject(ALREADY);
		});

		it("refuses a cancel that waited past the start for the lock", async () => {
			const session = await makeSession(studio, { startsInHours: 1 });
			const result = await whileSessionLocked(
				studio,
				session.id,
				() => cancelSession(session.id),
				async () => {
					vi.setSystemTime(at(2));
				},
			);
			expect(result).toMatchObject(STARTED);
			expect((await row(session.id)).cancelledAt).toBeNull();
		});

		it("allows the 200th cancel and refuses the 201st", async () => {
			// The real sessions first: makeSession takes the latest, which would otherwise be a filler.
			const two_hundredth = await makeSession(studio);
			const one_more = await makeSession(studio, { startsInHours: 50 });
			await fillCancelled(studio, 199);
			await bookOwner(studio, one_more.id, [studio.biscuit]);
			await addEntry(studio, one_more.id, studio.juniper);

			expect(await cancelSession(two_hundredth.id)).toMatchObject(DONE);
			expect(await cancelSession(one_more.id)).toMatchObject(LIMIT);

			expect(await cancelledCount(studio)).toBe(200);
			expect((await row(one_more.id)).cancelledAt).toBeNull();
			expect(await entriesOf(one_more.id)).toHaveLength(1);
			expect(await inbox(studio)).toEqual([]);
		});

		it("counts the limit per demo", async () => {
			await fillCancelled(other, 200);
			const session = await makeSession(studio);
			expect(await cancelSession(session.id)).toMatchObject(DONE);
		});

		it("cancels nothing and sends nothing when the write fails part way", async () => {
			const session = await makeSession(studio);
			await bookOwner(studio, session.id, [studio.biscuit]);
			await addEntry(studio, session.id, studio.juniper);
			// The waitlist delete fails in the database, after the cancelled time has been written.
			await prisma.$executeRawUnsafe(
				`CREATE FUNCTION fail_waitlist_delete() RETURNS trigger AS $$ BEGIN RAISE EXCEPTION 'boom'; END $$ LANGUAGE plpgsql`,
			);
			await prisma.$executeRawUnsafe(
				`CREATE TRIGGER fail_waitlist_delete BEFORE DELETE ON "WaitlistEntry" FOR EACH ROW EXECUTE FUNCTION fail_waitlist_delete()`,
			);
			try {
				expect(await cancelSession(session.id)).toMatchObject({
					ok: false,
					code: "SERVER",
					message: "We could not cancel this session. Try again in a moment.",
				});
			} finally {
				await prisma.$executeRawUnsafe(`DROP TRIGGER fail_waitlist_delete ON "WaitlistEntry"`);
				await prisma.$executeRawUnsafe(`DROP FUNCTION fail_waitlist_delete`);
			}
			expect((await row(session.id)).cancelledAt).toBeNull();
			expect(await entriesOf(session.id)).toHaveLength(1);
			expect(await inbox(studio)).toEqual([]);
		});
	});

	describe("the owner's email", () => {
		const HELLO = "Hello,";
		const AGAIN = "You are welcome to book another session at any time.";
		// NOW + 48 hours is Friday 5 June 2026, 13:00 London.
		const when = (className: string) => `The studio has cancelled ${className} on Friday 5 June at 13:00`;

		async function onlyMail() {
			const mail = await inbox(studio);
			expect(mail).toHaveLength(1);
			return mail[0];
		}

		it("names the booked dogs, across several bookings", async () => {
			const session = await makeSession(studio, { capacity: 4 });
			await bookOwner(studio, session.id, [studio.juniper]);
			await bookOwner(studio, session.id, [studio.biscuit]);
			await bookDogs(studio, session.id, 1);

			await cancelSession(session.id);

			const mail = await onlyMail();
			const owner = await prisma.user.findUniqueOrThrow({ where: { id: studio.ownerId } });
			expect(mail.toAddress).toBe(owner.email);
			expect(mail.subject).toBe(`Session cancelled: ${session.classType.name}, Fri 5 Jun at 13:00`);
			expect(mail.paragraphs).toEqual([
				HELLO,
				`${when(session.classType.name)}, so your booking for Biscuit and Juniper is cancelled.`,
				AGAIN,
			]);
			expect(mail.signOff).toBe("Nama-Stay (a fictional studio)");
			expect(await inbox(other)).toEqual([]);
		});

		it("says one waiting dog has been taken off the waitlist, with no booking sentence", async () => {
			const session = await makeSession(studio, { capacity: 1 });
			await bookDogs(studio, session.id, 1);
			await addEntry(studio, session.id, studio.juniper);

			await cancelSession(session.id);

			expect((await onlyMail()).paragraphs).toEqual([
				HELLO,
				`${when(session.classType.name)}.`,
				"Juniper has been taken off the waitlist.",
				AGAIN,
			]);
		});

		it("says held and waiting dogs have been taken off the waitlist", async () => {
			const session = await makeSession(studio, { capacity: 1 });
			await addEntry(studio, session.id, studio.biscuit, { until: at(2) });
			await addEntry(studio, session.id, studio.juniper);

			await cancelSession(session.id);

			expect((await onlyMail()).paragraphs).toEqual([
				HELLO,
				`${when(session.classType.name)}.`,
				"Biscuit and Juniper have been taken off the waitlist.",
				AGAIN,
			]);
		});

		it("sends one email for booked, held and waiting dogs together", async () => {
			const session = await makeSession(studio, { capacity: 2 });
			await bookOwner(studio, session.id, [studio.biscuit]);
			await addEntry(studio, session.id, studio.juniper, { until: at(2) });
			await addEntry(studio, session.id, await laterDog(studio, "Mochi"));

			await cancelSession(session.id);

			expect((await onlyMail()).paragraphs).toEqual([
				HELLO,
				`${when(session.classType.name)}, so your booking for Biscuit is cancelled.`,
				"Juniper and Mochi have been taken off the waitlist.",
				AGAIN,
			]);
		});

		it("sends nothing when only studio regulars were booked", async () => {
			const session = await makeSession(studio, { capacity: 3 });
			await bookDogs(studio, session.id, 3);
			await cancelSession(session.id);
			expect(await prisma.demoEmail.count()).toBe(0);
		});

		it("keeps the cancel and reports success when the send fails", async () => {
			const session = await makeSession(studio);
			await bookOwner(studio, session.id, [studio.biscuit]);
			const send = vi.spyOn(mailer, "send").mockRejectedValue(new Error("down"));

			expect(await cancelSession(session.id)).toMatchObject(DONE);

			expect(send).toHaveBeenCalledTimes(1);
			expect((await row(session.id)).cancelledAt).toEqual(NOW);
			expect(logCalls.some((call) => JSON.stringify(call).includes(session.id) && /fail/i.test(String(call[0])))).toBe(true);
		});
	});

	describe("races", () => {
		// Each request reads its own login, so two actors can run at once.
		const actor = new AsyncLocalStorage<ReturnType<typeof sessionFor>>();
		const asOwner = <T>(run: () => Promise<T>) => actor.run(sessionFor(studio, "OWNER"), run);
		const asAdmin = <T>(run: () => Promise<T>) => actor.run(sessionFor(studio, "ADMIN"), run);
		beforeEach(() => auth.mockImplementation(async () => actor.getStore() ?? null));
		afterEach(() => auth.mockReset());

		const bookBiscuit = (sessionId: string) => bookSession(sessionId, undefined, formData({ dog: studio.biscuit }));

		it("covers a booking made while the cancel waits for the session lock", async () => {
			const session = await makeSession(studio);

			const result = await whileSessionLocked(
				studio,
				session.id,
				() => asAdmin(() => cancelSession(session.id)),
				async (tx) => {
					const booking = await tx.booking.create({
						data: { demoSessionId: studio.demoSessionId, classSessionId: session.id, ownerUserId: studio.ownerId },
					});
					await tx.bookingDog.create({
						data: {
							demoSessionId: studio.demoSessionId,
							bookingId: booking.id,
							classSessionId: session.id,
							dogId: studio.biscuit,
						},
					});
				},
			);

			expect(result).toMatchObject(DONE);
			const mail = await inbox(studio);
			expect(mail).toHaveLength(1);
			expect(mail[0].paragraphs.join(" ")).toContain("your booking for Biscuit is cancelled");
		});

		it("leaves a racing booking either cancelled with the session or refused", async () => {
			for (let round = 0; round < 4; round++) {
				const session = await makeSession(studio);
				await prisma.demoEmail.deleteMany({ where: { demoSessionId: studio.demoSessionId } });
				const book = () =>
					asOwner(() => bookBiscuit(session.id)).then(
						(value) => ({ redirected: false, value }),
						(error: unknown) => ({ redirected: true, value: String(error) }),
					);
				const cancel = () => asAdmin(() => cancelSession(session.id));

				const [booked, cancelled] =
					round % 2 === 0 ? await Promise.all([book(), cancel()]) : (await Promise.all([cancel(), book()])).reverse();

				expect(cancelled).toMatchObject(DONE);
				const mail = (await inbox(studio)).filter((email) => email.subject.startsWith("Session cancelled"));
				const kept = (await rowsOf(session.id)).dogs.length;
				const outcome = booked as { redirected: boolean; value: unknown };
				if (outcome.redirected) {
					expect(kept).toBe(1);
					expect(mail).toHaveLength(1);
				} else {
					expect(outcome.value).toMatchObject({ ok: false, payload: { problem: { kind: "cancelled" } } });
					expect(kept).toBe(0);
					expect(mail).toEqual([]);
				}
			}
		});

		it("leaves no waitlist place behind when a join races the cancel", async () => {
			const session = await makeSession(studio, { capacity: 1 });
			await bookDogs(studio, session.id, 1);

			const [cancelled] = await Promise.all([
				asAdmin(() => cancelSession(session.id)),
				asOwner(() => joinWaitlist(session.id, undefined, formData({ dog: studio.biscuit }))).catch(() => undefined),
			]);

			expect(cancelled).toMatchObject(DONE);
			expect(await entriesOf(session.id)).toEqual([]);
		});

		it("cancels once and sends one email for two cancels at once", async () => {
			const session = await makeSession(studio);
			await bookOwner(studio, session.id, [studio.biscuit]);

			const results = await Promise.all([asAdmin(() => cancelSession(session.id)), asAdmin(() => cancelSession(session.id))]);

			expect(results.filter((result) => result.ok)).toHaveLength(1);
			expect(results.find((result) => !result.ok)).toMatchObject(ALREADY);
			expect(await inbox(studio)).toHaveLength(1);
		});

		it("ends at 200 when two different sessions are cancelled at once with 199 cancelled", async () => {
			const first = await makeSession(studio);
			const second = await makeSession(studio, { startsInHours: 50 });
			await fillCancelled(studio, 199);

			const results = await Promise.all([asAdmin(() => cancelSession(first.id)), asAdmin(() => cancelSession(second.id))]);

			expect(results.filter((result) => result.ok)).toHaveLength(1);
			expect(results.find((result) => !result.ok)).toMatchObject(LIMIT);
			expect(await cancelledCount(studio)).toBe(200);
		});
	});
});
