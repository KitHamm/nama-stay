import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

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
const { joinWaitlist, claimSpots, declineSpots, leaveWaitlist } = await import("@/app/actions/waitlist");
const { bookSession } = await import("@/app/actions/bookings");
const { bookingFlashMessage } = await import("@/lib/bookings/flash");
const { mailer } = await import("@/lib/email/mailer");
const { resetDatabase } = await import("../../../utils/db");
const { NOW, bookDogs, formData, sessionFor } = await import("../../../utils/studio");
const { addEntry, at, bookedCount, entriesOf, inbox, makeFullSession, makeSession, makeWaitlistStudio, addOwnerDog, subjects, takenCount } =
	await import("../../../utils/waitlist");
type Studio = Awaited<ReturnType<typeof makeWaitlistStudio>>;

function dogForm(dogIds: string[], extra: Record<string, string> = {}) {
	const data = formData(extra);
	for (const id of dogIds) data.append("dog", id);
	return data;
}
const join = (sessionId: string, dogIds: string[]) => joinWaitlist(sessionId, undefined, dogForm(dogIds));
const claim = (sessionId: string, dogIds: string[], extra: Record<string, string> = {}) =>
	claimSpots(sessionId, undefined, dogForm(dogIds, extra));
const leave = (entryId: string) => leaveWaitlist(undefined, formData({ entry: entryId }));

const flash = () => bookingFlashMessage(cookieSet.mock.calls.at(-1)?.[1]);

async function expectAccount(promise: Promise<unknown>) {
	await expect(promise).rejects.toThrow("REDIRECT:/account");
}

const problem = (kind: string) => ({ ok: false, payload: { problem: { kind } } });

describe("waitlist actions against the database", () => {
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
		auth.mockResolvedValue(sessionFor(studio, "OWNER"));
	});
	afterEach(() => vi.useRealTimers());

	describe("authorization, before anything is written", () => {
		const calls: [string, (sessionId: string, entryId: string) => Promise<unknown>][] = [
			["joinWaitlist", (sessionId) => join(sessionId, [studio.juniper])],
			["claimSpots", (sessionId) => claim(sessionId, [studio.biscuit])],
			["declineSpots", (sessionId) => declineSpots(sessionId, [studio.biscuit])],
			["leaveWaitlist", (_sessionId, entryId) => leave(entryId)],
		];

		it.each(calls)("%s refuses a signed-out caller and the admin", async (_name, call) => {
			const session = await makeSession(studio);
			const entry = await addEntry(studio, session.id, studio.biscuit, { until: at(2) });
			const reads = vi.spyOn(prisma, "$transaction");

			auth.mockResolvedValue(null);
			expect(await call(session.id, entry.id)).toMatchObject({ ok: false, code: "NOT_AUTHORIZED" });
			auth.mockResolvedValue(sessionFor(studio, "ADMIN"));
			expect(await call(session.id, entry.id)).toMatchObject({ ok: false, code: "FORBIDDEN" });

			expect(reads).not.toHaveBeenCalled();
			expect(await entriesOf(session.id)).toEqual([{ dogId: studio.biscuit, until: at(2) }]);
			expect(cookieSet).not.toHaveBeenCalled();
		});
	});

	describe("joinWaitlist", () => {
		it("gives two dogs two places in the order the dogs are listed, whatever order they were sent in", async () => {
			const session = await makeFullSession(studio);

			await expectAccount(join(session.id, [studio.juniper, studio.biscuit]));

			expect(await entriesOf(session.id)).toEqual([
				{ dogId: studio.biscuit, until: null },
				{ dogId: studio.juniper, until: null },
			]);
			expect(flash()).toMatchObject({ title: "Biscuit and Juniper are on the waitlist." });
			expect(await inbox(studio)).toEqual([]);
		});

		it("names one dog in the flash", async () => {
			const session = await makeFullSession(studio);
			await expectAccount(join(session.id, [studio.biscuit]));
			expect(flash()).toMatchObject({ title: "Biscuit is on the waitlist." });
		});

		it("lets the rest of an owner's dogs wait once the ones that fit have filled the session", async () => {
			const session = await makeSession(studio, { capacity: 1 });
			await expectAccount(bookSession(session.id, undefined, dogForm([studio.biscuit])));
			await expectAccount(join(session.id, [studio.juniper]));
			expect(await entriesOf(session.id)).toEqual([{ dogId: studio.juniper, until: null }]);
		});

		it("refuses no dogs", async () => {
			const session = await makeFullSession(studio);
			expect(await join(session.id, [])).toMatchObject({
				...problem("no-dogs"),
				message: "Choose at least one dog.",
			});
			expect(await entriesOf(session.id)).toEqual([]);
		});

		it("refuses when a spot is on sale, keeping the selection", async () => {
			const session = await makeSession(studio, { capacity: 1 });
			expect(await join(session.id, [studio.biscuit])).toMatchObject({
				ok: false,
				message: "A spot is available. You can book now.",
				payload: { problem: { kind: "spots-open" }, selected: [studio.biscuit] },
			});
			expect(await entriesOf(session.id)).toEqual([]);
			expect(await bookedCount(session.id)).toBe(0);
			expect(cookieSet).not.toHaveBeenCalled();
		});

		it("counts a held spot as taken, so the session can still be joined", async () => {
			const session = await makeSession(studio, { capacity: 1 });
			await addEntry(studio, session.id, studio.biscuit, { until: at(2) });
			await expectAccount(join(session.id, [studio.juniper]));
		});

		it("refuses a session that has started", async () => {
			const session = await makeFullSession(studio, { startsInHours: 0 });
			expect(await join(session.id, [studio.biscuit])).toMatchObject(problem("started"));
			expect(await entriesOf(session.id)).toEqual([]);
		});

		it.each([
			[
				"already booked in",
				async (id: string) =>
					void (await prisma.bookingDog.updateMany({ where: { classSessionId: id }, data: { dogId: studio.biscuit } })),
			],
			["already waiting", async (id: string) => void (await addEntry(studio, id, studio.biscuit))],
			["removed", async () => void (await prisma.dog.update({ where: { id: studio.biscuit }, data: { removedAt: NOW } }))],
		])("refuses the whole join when a ticked dog is %s, saying it can no longer join this waitlist", async (_label, arrange) => {
			const session = await makeFullSession(studio, { capacity: 1 });
			await arrange(session.id);
			const before = await entriesOf(session.id);

			expect(await join(session.id, [studio.biscuit, studio.juniper])).toMatchObject({
				ok: false,
				message: "Some of these dogs can no longer join this waitlist.",
				payload: { problem: { kind: "unjoinable" } },
			});
			expect(await entriesOf(session.id)).toEqual(before);
		});

		it.each([
			["another demo's dog", () => other.biscuit],
			["a made-up id", () => "not-a-dog"],
		])("refuses %s together with a real dog and writes nothing", async (_label, id) => {
			const session = await makeFullSession(studio);
			expect(await join(session.id, [studio.biscuit, id()])).toMatchObject({ ok: false, code: "CONFLICT" });
			expect(await prisma.waitlistEntry.count()).toBe(0);
		});

		it("refuses a studio regular's dog of the same demo", async () => {
			const session = await makeFullSession(studio);
			const regular = await prisma.dog.findFirstOrThrow({ where: { demoSessionId: studio.demoSessionId, ownerUserId: null } });
			expect(await join(session.id, [regular.id])).toMatchObject({ ok: false, code: "CONFLICT" });
			expect(await prisma.waitlistEntry.count()).toBe(0);
		});

		it("treats another demo's session, a made-up id and an over-long id as not found", async () => {
			const theirs = await makeFullSession(other);
			for (const id of [theirs.id, "no-such-session", "x".repeat(100)]) {
				expect(await join(id, [studio.biscuit])).toMatchObject({ ok: false, code: "NOT_FOUND" });
			}
			expect(await prisma.waitlistEntry.count()).toBe(0);
		});

		it("leaves one place per dog after a double submit", async () => {
			const session = await makeFullSession(studio);
			const results = await Promise.allSettled([join(session.id, [studio.biscuit]), join(session.id, [studio.biscuit])]);
			expect(results.filter((r) => r.status === "rejected")).toHaveLength(1);
			expect(await entriesOf(session.id)).toEqual([{ dogId: studio.biscuit, until: null }]);
		});

		it("returns the join-failed message on a database failure", async () => {
			const session = await makeFullSession(studio);
			vi.spyOn(prisma, "$transaction").mockRejectedValueOnce(new Error("db down"));
			expect(await join(session.id, [studio.biscuit])).toMatchObject({
				ok: false,
				code: "SERVER",
				message: "We could not add your dogs to the waitlist. Try again in a moment.",
			});
			expect(cookieSet).not.toHaveBeenCalled();
		});
	});

	describe("claimSpots", () => {
		it("books the ticked held dogs as one booking with one confirmation", async () => {
			const session = await makeSession(studio, { capacity: 2 });
			await addEntry(studio, session.id, studio.biscuit, { until: at(2) });
			await addEntry(studio, session.id, studio.juniper, { until: at(2) });

			await expectAccount(claim(session.id, [studio.biscuit, studio.juniper]));

			const bookings = await prisma.booking.findMany({ where: { classSessionId: session.id }, include: { dogs: true } });
			expect(bookings).toHaveLength(1);
			expect(bookings[0]).toMatchObject({ ownerUserId: studio.ownerId, demoSessionId: studio.demoSessionId });
			expect(bookings[0].dogs.map((d) => d.dogId).sort()).toEqual([studio.biscuit, studio.juniper].sort());
			expect(await entriesOf(session.id)).toEqual([]);
			expect(await inbox(studio)).toHaveLength(1);
			expect((await subjects(studio))[0]).toMatch(/^Booking confirmed/);
			expect(flash()).toMatchObject({ title: "Booking confirmed." });
		});

		it("leaves an unticked dog's hold in place", async () => {
			const session = await makeSession(studio, { capacity: 2 });
			await addEntry(studio, session.id, studio.biscuit, { until: at(2) });
			await addEntry(studio, session.id, studio.juniper, { until: at(2) });

			await expectAccount(claim(session.id, [studio.biscuit]));

			expect(await entriesOf(session.id)).toEqual([{ dogId: studio.juniper, until: at(2) }]);
			expect(await takenCount(session.id)).toBe(2);
		});

		it("claims a hold a moment before its deadline", async () => {
			const session = await makeSession(studio);
			await addEntry(studio, session.id, studio.biscuit, { until: new Date(NOW.getTime() + 1) });
			await expectAccount(claim(session.id, [studio.biscuit]));
			expect(await bookedCount(session.id)).toBe(1);
		});

		it("refuses a hold at its deadline, books nothing and passes the spot to the next dog", async () => {
			const session = await makeSession(studio, { capacity: 1 });
			await addEntry(studio, session.id, studio.biscuit, { until: NOW });
			await addEntry(studio, session.id, studio.juniper, { joinedAt: at(1) });

			expect(await claim(session.id, [studio.biscuit])).toMatchObject({
				...problem("hold-ended"),
				message: "This hold has ended.",
			});

			expect(await bookedCount(session.id)).toBe(0);
			expect(await entriesOf(session.id)).toEqual([{ dogId: studio.juniper, until: at(2) }]);
			const sent = await subjects(studio);
			expect(sent).toHaveLength(2);
			expect(sent.some((s) => s.startsWith("Hold ended: "))).toBe(true);
			expect(sent.some((s) => s.startsWith("A spot is held for Juniper: "))).toBe(true);
		});

		it("still says the hold has ended after the job removed it, going by the deadline the form showed", async () => {
			const session = await makeSession(studio);
			expect(await claim(session.id, [studio.biscuit], { [`until:${studio.biscuit}`]: at(-1).toISOString() })).toMatchObject(
				problem("hold-ended"),
			);
			expect(await bookedCount(session.id)).toBe(0);
		});

		it("says no longer, not ended, for a dog whose shown deadline is still ahead (declined in another tab)", async () => {
			const session = await makeSession(studio);
			expect(await claim(session.id, [studio.biscuit], { [`until:${studio.biscuit}`]: at(1).toISOString() })).toMatchObject(
				problem("unbookable"),
			);
			expect(await bookedCount(session.id)).toBe(0);
		});

		it("cannot be used to book a spot with a forged deadline and no hold", async () => {
			const session = await makeSession(studio);
			await claim(session.id, [studio.biscuit], { [`until:${studio.biscuit}`]: at(100).toISOString() });
			expect(await bookedCount(session.id)).toBe(0);
		});

		it("cannot claim for a dog that is only waiting", async () => {
			const session = await makeFullSession(studio);
			await addEntry(studio, session.id, studio.biscuit);
			expect(await claim(session.id, [studio.biscuit])).toMatchObject(problem("unbookable"));
			expect(await bookedCount(session.id)).toBe(2);
			expect(await entriesOf(session.id)).toEqual([{ dogId: studio.biscuit, until: null }]);
		});

		it("books none of the dogs when one of them has no hold", async () => {
			const session = await makeSession(studio);
			await addEntry(studio, session.id, studio.biscuit, { until: at(2) });
			expect(await claim(session.id, [studio.biscuit, studio.juniper])).toMatchObject(problem("unbookable"));
			expect(await bookedCount(session.id)).toBe(0);
			expect(await entriesOf(session.id)).toEqual([{ dogId: studio.biscuit, until: at(2) }]);
		});

		it("refuses no dogs, and a session that has started", async () => {
			const session = await makeSession(studio, { startsInHours: 0 });
			await addEntry(studio, session.id, studio.biscuit, { until: at(2) });
			expect(await claim(session.id, [])).toMatchObject(problem("no-dogs"));
			expect(await claim(session.id, [studio.biscuit])).toMatchObject(problem("started"));
			expect(await bookedCount(session.id)).toBe(0);
		});

		it("treats another demo's session and another owner's hold as missing", async () => {
			const theirs = await makeSession(other);
			await addEntry(other, theirs.id, other.biscuit, { until: at(2) });
			expect(await claim(theirs.id, [other.biscuit])).toMatchObject({ ok: false, code: "NOT_FOUND" });
			expect(await claim(theirs.id, [studio.biscuit])).toMatchObject({ ok: false, code: "NOT_FOUND" });
			const mine = await makeSession(studio);
			expect(await claim(mine.id, [other.biscuit])).toMatchObject({ ok: false });
			expect(await bookedCount(theirs.id)).toBe(0);
			expect(await entriesOf(theirs.id)).toHaveLength(1);
		});

		it("books once when claimed twice at the same moment", async () => {
			const session = await makeSession(studio, { capacity: 1 });
			await addEntry(studio, session.id, studio.biscuit, { until: at(2) });

			const results = await Promise.allSettled([claim(session.id, [studio.biscuit]), claim(session.id, [studio.biscuit])]);

			expect(results.filter((r) => r.status === "rejected")).toHaveLength(1);
			expect(await prisma.booking.count({ where: { classSessionId: session.id } })).toBe(1);
			expect(await takenCount(session.id)).toBe(1);
			expect(await inbox(studio)).toHaveLength(1);
		});

		it("never overfills when two different claims run at once", async () => {
			const session = await makeSession(studio, { capacity: 2 });
			await addEntry(studio, session.id, studio.biscuit, { until: at(2) });
			await addEntry(studio, session.id, studio.juniper, { until: at(2) });

			await Promise.allSettled([claim(session.id, [studio.biscuit]), claim(session.id, [studio.juniper])]);

			expect(await bookedCount(session.id)).toBe(2);
			expect(await takenCount(session.id)).toBe(2);
		});

		it("keeps the booking when the confirmation email fails", async () => {
			const session = await makeSession(studio);
			await addEntry(studio, session.id, studio.biscuit, { until: at(2) });
			vi.spyOn(mailer, "send").mockRejectedValue(new Error("mail down"));

			await expectAccount(claim(session.id, [studio.biscuit]));
			expect(await bookedCount(session.id)).toBe(1);
		});

		it("never logs a dog's name", async () => {
			const session = await makeSession(studio);
			await addEntry(studio, session.id, studio.biscuit, { until: at(2) });
			await addEntry(studio, session.id, studio.juniper, { until: NOW });
			vi.spyOn(mailer, "send").mockRejectedValue(new Error("mail down"));
			await expectAccount(claim(session.id, [studio.biscuit]));
			await claim(session.id, [studio.biscuit]);
			expect(logCalls.length).toBeGreaterThan(0);
			expect(JSON.stringify(logCalls)).not.toMatch(/Biscuit|Juniper/);
		});

		it("returns the save-failed message on a database failure and keeps the hold", async () => {
			const session = await makeSession(studio);
			await addEntry(studio, session.id, studio.biscuit, { until: at(2) });
			vi.spyOn(prisma, "$transaction").mockRejectedValueOnce(new Error("db down"));
			expect(await claim(session.id, [studio.biscuit])).toMatchObject({ ok: false, code: "SERVER" });
			expect(await entriesOf(session.id)).toHaveLength(1);
		});
	});

	describe("held spots block booking", () => {
		it("counts a held spot as taken when another dog is booked", async () => {
			const session = await makeSession(studio, { capacity: 1 });
			await addEntry(studio, session.id, studio.biscuit, { until: at(2) });
			expect(await bookSession(session.id, undefined, dogForm([studio.juniper]))).toMatchObject(problem("full"));
			expect(await bookedCount(session.id)).toBe(0);
		});

		it("ends a lapsed hold before booking, so its spot goes to the line and not to the booker", async () => {
			const session = await makeSession(studio, { capacity: 1 });
			const third = await addOwnerDog(studio, "Pickle");
			await addEntry(studio, session.id, studio.biscuit, { until: at(-1) });
			await addEntry(studio, session.id, studio.juniper, { joinedAt: at(1) });

			expect(await bookSession(session.id, undefined, dogForm([third.id]))).toMatchObject(problem("full"));
			expect(await entriesOf(session.id)).toEqual([{ dogId: studio.juniper, until: at(2) }]);
		});

		it("lets a lapsed hold's spot be booked when nobody is waiting", async () => {
			const session = await makeSession(studio, { capacity: 1 });
			await addEntry(studio, session.id, studio.biscuit, { until: at(-1) });
			await expectAccount(bookSession(session.id, undefined, dogForm([studio.juniper])));
			expect(await entriesOf(session.id)).toEqual([]);
		});
	});

	describe("declineSpots", () => {
		async function heldWithLine() {
			const session = await makeSession(studio, { capacity: 1 });
			await addEntry(studio, session.id, studio.biscuit, { until: at(2) });
			await addEntry(studio, session.id, studio.juniper, { joinedAt: at(1) });
			return session;
		}

		it("gives up the spot, offers it to the next dog and emails only about the offer", async () => {
			const session = await heldWithLine();

			await expectAccount(declineSpots(session.id, [studio.biscuit]));

			expect(await entriesOf(session.id)).toEqual([{ dogId: studio.juniper, until: at(2) }]);
			const sent = await subjects(studio);
			expect(sent).toHaveLength(1);
			expect(sent[0]).toMatch(/^A spot is held for Juniper: /);
			expect(flash()).toMatchObject({ title: "You have given up the spot." });
		});

		it("gives up only the dogs named, and names several spots in the plural", async () => {
			const session = await makeSession(studio, { capacity: 3 });
			const third = await addOwnerDog(studio, "Pickle");
			for (const dogId of [studio.biscuit, studio.juniper, third.id]) await addEntry(studio, session.id, dogId, { until: at(2) });

			await expectAccount(declineSpots(session.id, [studio.biscuit, studio.juniper]));

			expect(await entriesOf(session.id)).toEqual([{ dogId: third.id, until: at(2) }]);
			expect(flash()).toMatchObject({ title: "You have given up the spots." });
		});

		it("says already removed when nothing is held, leaving a waiting dog in line", async () => {
			const session = await makeFullSession(studio);
			await addEntry(studio, session.id, studio.biscuit);
			await expectAccount(declineSpots(session.id, [studio.biscuit]));
			expect(flash()).toMatchObject({ title: "This was already removed from the waitlist." });
			expect(await entriesOf(session.id)).toHaveLength(1);
		});

		it("changes nothing once the session has started", async () => {
			const session = await makeSession(studio, { startsInHours: 0 });
			await addEntry(studio, session.id, studio.biscuit, { until: at(1) });
			await expectAccount(declineSpots(session.id, [studio.biscuit]));
			expect(flash()).toMatchObject({ title: "This session has already started." });
			expect(await entriesOf(session.id)).toHaveLength(1);
		});

		it("touches nothing of another demo's or for bad input", async () => {
			const theirs = await makeSession(other);
			await addEntry(other, theirs.id, other.biscuit, { until: at(2) });
			await expectAccount(declineSpots(theirs.id, [other.biscuit]));
			await expectAccount(declineSpots(theirs.id, "nope" as unknown as string[]));
			await expectAccount(declineSpots(theirs.id, []));
			expect(await entriesOf(theirs.id)).toHaveLength(1);
		});

		it("returns its failure message on a database failure", async () => {
			const session = await heldWithLine();
			vi.spyOn(prisma, "$transaction").mockRejectedValueOnce(new Error("db down"));
			expect(await declineSpots(session.id, [studio.biscuit])).toMatchObject({
				ok: false,
				code: "SERVER",
				message: "We could not give up the spot. Try again in a moment.",
			});
		});
	});

	describe("leaveWaitlist", () => {
		it("removes a waiting dog and sends nothing", async () => {
			const session = await makeFullSession(studio);
			const entry = await addEntry(studio, session.id, studio.biscuit);
			await expectAccount(leave(entry.id));
			expect(await entriesOf(session.id)).toEqual([]);
			expect(flash()).toMatchObject({ title: "Biscuit has left the waitlist." });
			expect(await inbox(studio)).toEqual([]);
		});

		it("passes on a spot held for the dog that leaves", async () => {
			const session = await makeSession(studio, { capacity: 1 });
			const entry = await addEntry(studio, session.id, studio.biscuit, { until: at(2) });
			await addEntry(studio, session.id, studio.juniper, { joinedAt: at(1) });

			await expectAccount(leave(entry.id));

			expect(await entriesOf(session.id)).toEqual([{ dogId: studio.juniper, until: at(2) }]);
			expect((await subjects(studio))[0]).toMatch(/^A spot is held for Juniper: /);
		});

		it("lets a dog that left join again at the back of the line", async () => {
			const session = await makeFullSession(studio);
			const entry = await addEntry(studio, session.id, studio.biscuit, { joinedAt: at(-2) });
			await addEntry(studio, session.id, studio.juniper, { joinedAt: at(-1) });
			await expectAccount(leave(entry.id));
			await expectAccount(join(session.id, [studio.biscuit]));
			expect((await entriesOf(session.id)).map((e) => e.dogId)).toEqual([studio.juniper, studio.biscuit]);
		});

		it("says already removed for a second leave, a made-up id and another demo's entry", async () => {
			const session = await makeFullSession(studio);
			const entry = await addEntry(studio, session.id, studio.biscuit);
			const theirs = await makeFullSession(other);
			const theirEntry = await addEntry(other, theirs.id, other.biscuit);
			await expectAccount(leave(entry.id));
			for (const id of [entry.id, "no-such-entry", theirEntry.id, ""]) {
				cookieSet.mockClear();
				await expectAccount(leave(id));
				expect(flash()).toMatchObject({ title: "This was already removed from the waitlist." });
			}
			expect(await entriesOf(theirs.id)).toHaveLength(1);
		});

		it("keeps the entry of another owner in the same demo", async () => {
			const session = await makeSession(studio, { capacity: 1 });
			await bookDogs(studio, session.id, 1);
			const entry = await addEntry(studio, session.id, studio.biscuit);
			await prisma.waitlistEntry.update({ where: { id: entry.id }, data: { ownerUserId: studio.adminId } });
			await expectAccount(leave(entry.id));
			expect(await entriesOf(session.id)).toHaveLength(1);
		});

		it("changes nothing once the session has started", async () => {
			const session = await makeFullSession(studio, { startsInHours: 0 });
			const entry = await addEntry(studio, session.id, studio.biscuit);
			await expectAccount(leave(entry.id));
			expect(flash()).toMatchObject({ title: "This session has already started." });
			expect(await entriesOf(session.id)).toHaveLength(1);
		});

		it("returns its failure message on a database failure", async () => {
			const session = await makeFullSession(studio);
			const entry = await addEntry(studio, session.id, studio.biscuit);
			vi.spyOn(prisma, "$transaction").mockRejectedValueOnce(new Error("db down"));
			expect(await leave(entry.id)).toMatchObject({
				ok: false,
				code: "SERVER",
				message: "We could not remove your dog from the waitlist. Try again in a moment.",
			});
		});
	});
});
