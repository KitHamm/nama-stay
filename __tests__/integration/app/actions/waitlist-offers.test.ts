import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// The four things that free a spot (admin cancel, owner cancel, raised capacity, removing a booked dog), the offers they
// make and the emails they send.

const { auth, logCalls, hooks } = vi.hoisted(() => ({
	auth: vi.fn(),
	logCalls: [] as unknown[][],
	hooks: { afterSessionLocks: undefined as undefined | (() => Promise<void>) },
}));
vi.mock("server-only", () => ({}));
// The real locks, with a hook once the session locks are held: the gap in which a removal's first look at the dog's
// sessions is already out of date and the dog is not yet locked.
vi.mock("@/lib/bookings/session-locks", async (importOriginal) => {
	const actual = await importOriginal<typeof import("@/lib/bookings/session-locks")>();
	return {
		...actual,
		lockSessions: async (...args: Parameters<typeof actual.lockSessions>) => {
			await actual.lockSessions(...args);
			await hooks.afterSessionLocks?.();
		},
	};
});
vi.mock("@/auth", () => ({ auth }));
vi.mock("next-auth", () => ({ CredentialsSignin: class CredentialsSignin extends Error {} }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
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
const { bookSession, cancelBooking } = await import("@/app/actions/bookings");
const { removeDog } = await import("@/app/actions/dogs");
const { cancelBookingAsStudio } = await import("@/app/actions/studio/bookings");
const { updateClassType } = await import("@/app/actions/studio/class-types");
const { mailer } = await import("@/lib/email/mailer");
const { resetDatabase } = await import("../../../utils/db");
const { NOW, bookDogs, classTypeValues, clearUpcomingBookings, formData, sessionFor } = await import("../../../utils/studio");
const { addEntry, addOwnerDog, at, bookedCount, entriesOf, inbox, makeFullSession, makeSession, makeWaitlistStudio, subjects, takenCount } =
	await import("../../../utils/waitlist");
type Studio = Awaited<ReturnType<typeof makeWaitlistStudio>>;

/** The owner's own booking of these dogs. */
function ownerBooking(studio: Studio, sessionId: string, dogIds: string[]) {
	return prisma.booking.create({
		data: {
			demoSessionId: studio.demoSessionId,
			classSessionId: sessionId,
			ownerUserId: studio.ownerId,
			dogs: { create: dogIds.map((dogId) => ({ dogId, demoSessionId: studio.demoSessionId, classSessionId: sessionId })) },
		},
	});
}

const regularBooking = (sessionId: string) =>
	prisma.booking.findFirstOrThrow({ where: { classSessionId: sessionId, ownerUserId: null }, orderBy: { id: "asc" } });

describe("freeing a spot", () => {
	let studio: Studio;
	let other: Studio;

	beforeEach(async () => {
		vi.restoreAllMocks();
		vi.clearAllMocks();
		logCalls.length = 0;
		hooks.afterSessionLocks = undefined;
		await resetDatabase();
		vi.useFakeTimers({ toFake: ["Date"] });
		vi.setSystemTime(NOW);
		studio = await makeWaitlistStudio("ip-1");
		other = await makeWaitlistStudio("ip-2");
		auth.mockResolvedValue(sessionFor(studio, "ADMIN"));
	});
	afterEach(() => vi.useRealTimers());

	const asOwner = () => auth.mockResolvedValue(sessionFor(studio, "OWNER"));

	async function fullWithBothWaiting(capacity = 1, startsInHours = 48) {
		const session = await makeFullSession(studio, { capacity, startsInHours });
		await addEntry(studio, session.id, studio.biscuit, { joinedAt: at(-2) });
		await addEntry(studio, session.id, studio.juniper, { joinedAt: at(-1) });
		return session;
	}

	describe("the admin cancels a booking", () => {
		it("holds the one freed spot for the first dog only, for two hours, with one email and the hold in the message", async () => {
			const session = await fullWithBothWaiting();

			const result = await cancelBookingAsStudio((await regularBooking(session.id)).id);

			expect(result).toMatchObject({ ok: true, message: "Booking cancelled. A spot is held for Biscuit until 15:00." });
			expect(await bookedCount(session.id)).toBe(0);
			expect(await entriesOf(session.id)).toEqual([
				{ dogId: studio.biscuit, until: at(2) },
				{ dogId: studio.juniper, until: null },
			]);
			const sent = await inbox(studio);
			// A regular has no login, so the only email is the offer.
			expect(sent).toHaveLength(1);
			expect(sent[0].subject).toMatch(/^A spot is held for Biscuit: /);
			expect(sent[0].paragraphs.join("\n")).toContain("until 15:00");
			expect(sent[0].paragraphs.join("\n")).toContain(`/book/${session.id}`);
		});

		it("holds only until the session starts when that is sooner", async () => {
			const session = await fullWithBothWaiting(1, 1);
			await cancelBookingAsStudio((await regularBooking(session.id)).id);
			expect((await entriesOf(session.id))[0].until).toEqual(at(1));
		});

		it("offers two freed spots to two dogs in one email", async () => {
			const session = await makeSession(studio, { capacity: 2 });
			await bookDogs(studio, session.id, 2);
			await addEntry(studio, session.id, studio.biscuit, { joinedAt: at(-2) });
			await addEntry(studio, session.id, studio.juniper, { joinedAt: at(-1) });

			const result = await cancelBookingAsStudio((await regularBooking(session.id)).id);

			expect(result).toMatchObject({ message: "Booking cancelled. Spots are held for Biscuit and Juniper until 15:00." });
			expect(await subjects(studio)).toEqual([expect.stringMatching(/^Spots are held for Biscuit and Juniper: /)]);
			expect(await takenCount(session.id)).toBe(2);
		});

		it("cancels the visitor's own booking whole, and emails them that the studio did", async () => {
			const session = await makeSession(studio, { capacity: 2 });
			const booking = await ownerBooking(studio, session.id, [studio.biscuit, studio.juniper]);

			const result = await cancelBookingAsStudio(booking.id);

			expect(result).toMatchObject({ ok: true, message: "Booking cancelled." });
			expect(await bookedCount(session.id)).toBe(0);
			const sent = await inbox(studio);
			expect(sent).toHaveLength(1);
			expect(sent[0].subject).toMatch(/^Booking cancelled: /);
			expect(sent[0].paragraphs.join("\n")).toContain("The studio has cancelled your booking for Biscuit and Juniper");
		});

		it("is refused for a booking already gone, and offers nothing a second time", async () => {
			const session = await fullWithBothWaiting();
			const booking = await regularBooking(session.id);
			await cancelBookingAsStudio(booking.id);

			expect(await cancelBookingAsStudio(booking.id)).toMatchObject({
				ok: false,
				code: "NOT_FOUND",
				message: "This booking was already cancelled.",
			});
			expect(await inbox(studio)).toHaveLength(1);
		});

		it("is refused once the session has started, changing nothing", async () => {
			const session = await fullWithBothWaiting(1, 0);
			const booking = await regularBooking(session.id);
			expect(await cancelBookingAsStudio(booking.id)).toMatchObject({
				ok: false,
				code: "CONFLICT",
				message: "This session has already started, so its bookings can't be cancelled.",
			});
			expect(await bookedCount(session.id)).toBe(1);
			expect(await inbox(studio)).toEqual([]);
		});

		it("treats another demo's booking and made-up ids as gone", async () => {
			const theirs = await makeFullSession(other);
			const booking = await regularBooking(theirs.id);
			for (const id of [booking.id, "no-such-booking", "x".repeat(100)]) {
				expect(await cancelBookingAsStudio(id)).toMatchObject({ ok: false, code: "NOT_FOUND" });
			}
			expect(await bookedCount(theirs.id)).toBe(2);
		});

		it.each([
			["a signed-out caller", null, "NOT_AUTHORIZED"],
			["an owner", "OWNER" as const, "FORBIDDEN"],
		])("is refused for %s before anything is touched", async (_label, role, code) => {
			const session = await fullWithBothWaiting();
			const booking = await regularBooking(session.id);
			auth.mockResolvedValue(role ? sessionFor(studio, role) : null);
			const transaction = vi.spyOn(prisma, "$transaction");

			expect(await cancelBookingAsStudio(booking.id)).toMatchObject({ ok: false, code });
			expect(transaction).not.toHaveBeenCalled();
			expect(await bookedCount(session.id)).toBe(1);
		});

		it("returns its failure message on a database failure", async () => {
			const session = await fullWithBothWaiting();
			vi.spyOn(prisma, "$transaction").mockRejectedValueOnce(new Error("db down"));
			expect(await cancelBookingAsStudio((await regularBooking(session.id)).id)).toMatchObject({
				ok: false,
				code: "SERVER",
				message: "We could not cancel this booking. Try again in a moment.",
			});
			expect(await bookedCount(session.id)).toBe(1);
		});

		it("never undoes the cancellation when the email fails, and logs no names", async () => {
			const session = await fullWithBothWaiting();
			vi.spyOn(mailer, "send").mockRejectedValue(new Error("mail down"));

			expect(await cancelBookingAsStudio((await regularBooking(session.id)).id)).toMatchObject({ ok: true });

			expect(await bookedCount(session.id)).toBe(0);
			expect((await entriesOf(session.id))[0].until).toEqual(at(2));
			expect(logCalls.length).toBeGreaterThan(0);
			expect(JSON.stringify(logCalls)).not.toMatch(/Biscuit|Juniper|Filler/);
		});

		it("lets a freed spot with nobody waiting go on sale", async () => {
			const session = await makeFullSession(studio, { capacity: 1 });
			await cancelBookingAsStudio((await regularBooking(session.id)).id);
			expect(await takenCount(session.id)).toBe(0);
			expect(await inbox(studio)).toEqual([]);
		});
	});

	describe("an owner cancels a booking", () => {
		it("offers the spot to the next dog in line", async () => {
			const third = await addOwnerDog(studio, "Pickle");
			const session = await makeSession(studio, { capacity: 1 });
			const booking = await ownerBooking(studio, session.id, [third.id]);
			await addEntry(studio, session.id, studio.biscuit);
			asOwner();

			await expect(cancelBooking(booking.id)).rejects.toThrow("REDIRECT:/account");

			expect(await entriesOf(session.id)).toEqual([{ dogId: studio.biscuit, until: at(2) }]);
			const sent = await subjects(studio);
			expect(sent.filter((s) => s.startsWith("A spot is held for Biscuit: "))).toHaveLength(1);
			expect(sent.filter((s) => s.startsWith("Booking cancelled: "))).toHaveLength(1);
		});

		it("keeps the freed spot for the waiting dog when another booking races the cancellation", async () => {
			const third = await addOwnerDog(studio, "Pickle");
			const session = await makeSession(studio, { capacity: 1 });
			const booking = await ownerBooking(studio, session.id, [third.id]);
			await addEntry(studio, session.id, studio.biscuit);
			asOwner();

			const [booked, cancelled] = await Promise.allSettled([
				bookSession(session.id, undefined, formData({ dog: studio.juniper })),
				cancelBooking(booking.id),
			]);

			// Either order refuses the booking as full: before the cancel there is no spot, after it the spot is held.
			expect(booked).toMatchObject({ status: "fulfilled", value: { ok: false } });
			expect(String((cancelled as PromiseRejectedResult).reason)).toContain("REDIRECT:/account");
			expect(await bookedCount(session.id)).toBe(0);
			expect(await entriesOf(session.id)).toEqual([{ dogId: studio.biscuit, until: at(2) }]);
			expect(await takenCount(session.id)).toBe(1);
		});
	});

	describe("a booked dog is removed", () => {
		beforeEach(asOwner);

		it("offers its spot to the next dog in line", async () => {
			const third = await addOwnerDog(studio, "Pickle");
			const session = await makeSession(studio, { capacity: 1 });
			await ownerBooking(studio, session.id, [third.id]);
			await addEntry(studio, session.id, studio.biscuit);

			await expect(removeDog(third.id)).rejects.toThrow("REDIRECT:/dogs");

			expect(await entriesOf(session.id)).toEqual([{ dogId: studio.biscuit, until: at(2) }]);
			expect(await subjects(studio)).toEqual([expect.stringMatching(/^A spot is held for Biscuit: /)]);
		});

		it("deletes its places, in started sessions too, and passes on its hold at once", async () => {
			const held = await makeSession(studio, { capacity: 1 });
			const waiting = await makeFullSession(studio);
			const started = await makeFullSession(studio, { startsInHours: -1 });
			await addEntry(studio, held.id, studio.biscuit, { until: at(2), joinedAt: at(-2) });
			await addEntry(studio, held.id, studio.juniper, { joinedAt: at(-1) });
			await addEntry(studio, waiting.id, studio.biscuit);
			await addEntry(studio, started.id, studio.biscuit);

			await expect(removeDog(studio.biscuit)).rejects.toThrow("REDIRECT:/dogs");

			expect(await prisma.waitlistEntry.count({ where: { dogId: studio.biscuit } })).toBe(0);
			expect(await entriesOf(held.id)).toEqual([{ dogId: studio.juniper, until: at(2) }]);
			expect(await prisma.dog.findUnique({ where: { id: studio.biscuit } })).toBeNull();
		});

		it("leaves no waitlist place behind for a dog kept for its past bookings", async () => {
			const past = await makeSession(studio, { startsInHours: -48 });
			await ownerBooking(studio, past.id, [studio.biscuit]);
			const session = await makeFullSession(studio);
			await addEntry(studio, session.id, studio.biscuit);

			await expect(removeDog(studio.biscuit)).rejects.toThrow("REDIRECT:/dogs");

			expect(await entriesOf(session.id)).toEqual([]);
			expect((await prisma.dog.findUniqueOrThrow({ where: { id: studio.biscuit } })).removedAt).not.toBeNull();
		});

		/** Runs `change` in the gap of each of the first `times` removal attempts. Returns how many attempts there were. */
		function duringRemoval(times: number, change: (attempt: number) => Promise<unknown>) {
			const seen = { attempts: 0 };
			hooks.afterSessionLocks = async () => {
				const attempt = seen.attempts++;
				if (attempt < times) await change(attempt);
			};
			return seen;
		}

		const nothingLeftOfBiscuit = async () => {
			expect(await prisma.bookingDog.count({ where: { dogId: studio.biscuit } })).toBe(0);
			expect(await prisma.waitlistEntry.count({ where: { dogId: studio.biscuit } })).toBe(0);
			expect(await prisma.dog.findUnique({ where: { id: studio.biscuit } })).toBeNull();
		};

		it("retries when the dog is booked into a session the first look missed, and offers that spot on", async () => {
			const session = await makeSession(studio, { capacity: 1 });
			await addEntry(studio, session.id, studio.juniper);
			const seen = duringRemoval(1, () => ownerBooking(studio, session.id, [studio.biscuit]));

			await expect(removeDog(studio.biscuit)).rejects.toThrow("REDIRECT:/dogs");

			expect(seen.attempts).toBe(2);
			await nothingLeftOfBiscuit();
			expect(await prisma.booking.count({ where: { classSessionId: session.id } })).toBe(0);
			expect(await entriesOf(session.id)).toEqual([{ dogId: studio.juniper, until: at(2) }]);
		});

		it("retries when the dog joins a waitlist the first look missed", async () => {
			const session = await makeFullSession(studio);
			const seen = duringRemoval(1, () => addEntry(studio, session.id, studio.biscuit));

			await expect(removeDog(studio.biscuit)).rejects.toThrow("REDIRECT:/dogs");

			expect(seen.attempts).toBe(2);
			await nothingLeftOfBiscuit();
		});

		it("gives up after three attempts when the dog's sessions keep changing, removing nothing", async () => {
			const sessions = [await makeFullSession(studio), await makeFullSession(studio), await makeFullSession(studio)];
			const seen = duringRemoval(Infinity, (attempt) => addEntry(studio, sessions[attempt].id, studio.biscuit));

			const result = await removeDog(studio.biscuit);

			expect(result).toMatchObject({ ok: false, code: "SERVER", message: "We could not save your dog. Try again in a moment." });
			expect(seen.attempts).toBe(3);
			// The dog and the places it gained meanwhile are all as they were.
			expect((await prisma.dog.findUniqueOrThrow({ where: { id: studio.biscuit } })).removedAt).toBeNull();
			expect(await prisma.waitlistEntry.count({ where: { dogId: studio.biscuit } })).toBe(3);
			expect(await inbox(studio)).toEqual([]);
			expect(JSON.stringify(logCalls)).not.toMatch(/Biscuit/);
		});

		it("never overfills or deadlocks against a claim for the same dog", async () => {
			const { claimSpots } = await import("@/app/actions/waitlist");
			const session = await makeSession(studio, { capacity: 1 });
			await addEntry(studio, session.id, studio.biscuit, { until: at(2) });
			const data = formData({ dog: studio.biscuit });

			const results = await Promise.allSettled([claimSpots(session.id, undefined, data), removeDog(studio.biscuit)]);

			// The removal always succeeds; whichever goes first, no booking or place of the dog is left.
			expect(String((results[1] as PromiseRejectedResult).reason)).toContain("REDIRECT:/dogs");
			expect(await takenCount(session.id)).toBe(0);
		});
	});

	describe("a class type's capacity is raised", () => {
		async function twoFullSessions() {
			const template = await prisma.classSession.findFirstOrThrow({
				where: { demoSessionId: studio.demoSessionId, startsAt: { gt: NOW } },
				include: { classType: true },
				orderBy: { startsAt: "asc" },
			});
			const type = template.classType;
			const [first, second] = await clearUpcomingBookings(studio, type.id);
			for (const session of [first, second]) {
				await prisma.classSession.update({ where: { id: session.id }, data: { capacity: 1 } });
				await bookDogs(studio, session.id, 1, `F${session.id}`);
			}
			const save = (capacity: number) =>
				updateClassType(
					type.id,
					undefined,
					formData(
						classTypeValues({
							name: type.name,
							blurb: type.blurb,
							whoFor: type.whoFor ?? "",
							ownerNote: type.ownerNote ?? "",
							durationMinutes: String(type.durationMinutes),
							capacity: String(capacity),
						}),
					),
				);
			return { first, second, save };
		}

		it("offers each session's line its own spots, with one email per session, and puts spares on sale", async () => {
			const { first, second, save } = await twoFullSessions();
			await addEntry(studio, first.id, studio.biscuit, { joinedAt: at(-2) });
			await addEntry(studio, first.id, studio.juniper, { joinedAt: at(-1) });
			await addEntry(studio, second.id, studio.biscuit);

			expect(await save(4)).toMatchObject({ ok: true });

			expect(await entriesOf(first.id)).toEqual([
				{ dogId: studio.biscuit, until: at(2) },
				{ dogId: studio.juniper, until: at(2) },
			]);
			expect(await entriesOf(second.id)).toEqual([{ dogId: studio.biscuit, until: at(2) }]);
			expect((await subjects(studio)).map((s) => s.split(":")[0]).sort()).toEqual([
				"A spot is held for Biscuit",
				"Spots are held for Biscuit and Juniper",
			]);
			expect(await takenCount(first.id)).toBe(3);
			expect(await takenCount(second.id)).toBe(2);
		});

		it("refuses a capacity below booked plus held, naming the total", async () => {
			const { first, save } = await twoFullSessions();
			await prisma.classSession.update({ where: { id: first.id }, data: { capacity: 2 } });
			await addEntry(studio, first.id, studio.biscuit, { until: at(1) });

			const result = await save(1);

			expect(result).toMatchObject({ ok: false });
			expect(JSON.stringify(result)).toContain("has 2 spots booked or held; capacity can't go below 2.");
			expect((await prisma.classSession.findUniqueOrThrow({ where: { id: first.id } })).capacity).toBe(2);
		});

		it("does not count a lapsed hold against a lower capacity, and ends it", async () => {
			const { first, save } = await twoFullSessions();
			await prisma.classSession.update({ where: { id: first.id }, data: { capacity: 2 } });
			await addEntry(studio, first.id, studio.biscuit, { until: at(-1) });

			expect(await save(1)).toMatchObject({ ok: true });
			expect(await entriesOf(first.id)).toEqual([]);
		});
	});
});
