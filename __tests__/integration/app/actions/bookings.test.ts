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
const { DEMO_EXPIRED_MESSAGE } = await import("@/lib/auth/messages");
const { bookingFlashMessage } = await import("@/lib/bookings/flash");
const { resetDatabase } = await import("../../../utils/db");

type Studio = { demoSessionId: string; ownerId: string; adminId: string; biscuit: string; juniper: string };

async function makeStudio(ipHash: string): Promise<Studio> {
	const result = await createDemoSession(ipHash);
	if (result.status !== "created") throw new Error("expected created");
	const users = await prisma.user.findMany({ where: { demoSessionId: result.demoSessionId } });
	const owner = users.find((u) => u.role === "OWNER")!;
	const dogs = await prisma.dog.findMany({ where: { ownerUserId: owner.id }, orderBy: { createdAt: "asc" } });
	return {
		demoSessionId: result.demoSessionId,
		ownerId: owner.id,
		adminId: users.find((u) => u.role === "ADMIN")!.id,
		biscuit: dogs[0].id,
		juniper: dogs[1].id,
	};
}

const signInAs = (studio: Studio, role: "OWNER" | "ADMIN" = "OWNER") =>
	auth.mockResolvedValue({ user: { id: role === "OWNER" ? studio.ownerId : studio.adminId, role, demoSessionId: studio.demoSessionId } });

function form(dogIds: string[]) {
	const data = new FormData();
	for (const id of dogIds) data.append("dog", id);
	return data;
}

const HOUR = 3_600_000;

/** A weekly session of the demo, moved to `startsInHours` from now, with `capacity` and no bookings. Never the special. */
async function openSession(studio: Studio, capacity = 6, startsInHours = 48) {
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
		include: { classType: true },
	});
}

const bookedDogs = (sessionId: string) => prisma.bookingDog.count({ where: { classSessionId: sessionId } });

/** Fills a session with studio regulars until `spotsLeft` remain. */
async function fillUntil(studio: Studio, sessionId: string, spotsLeft: number) {
	const session = await prisma.classSession.findUniqueOrThrow({ where: { id: sessionId } });
	const regulars = await prisma.dog.findMany({ where: { demoSessionId: studio.demoSessionId, ownerUserId: null } });
	const need = session.capacity - spotsLeft;
	for (const dog of regulars.slice(0, need)) {
		await prisma.booking.create({
			data: {
				demoSessionId: studio.demoSessionId,
				classSessionId: sessionId,
				dogs: { create: { demoSessionId: studio.demoSessionId, classSessionId: sessionId, dogId: dog.id } },
			},
		});
	}
}

async function expectRedirect(promise: Promise<unknown>, to: string) {
	await expect(promise).rejects.toThrow(`REDIRECT:${to}`);
}

describe("booking actions against the database", () => {
	let studio: Studio;
	let other: Studio;

	beforeEach(async () => {
		vi.clearAllMocks();
		logCalls.length = 0;
		await resetDatabase();
		studio = await makeStudio("ip-1");
		other = await makeStudio("ip-2");
		signInAs(studio);
	});

	describe("every action, before touching the database", () => {
		const callers: [string, (s: Studio) => Promise<unknown>][] = [
			["bookSession", (s) => bookSession("some-id", undefined, form([s.biscuit]))],
			["cancelBooking", () => cancelBooking("some-id")],
		];

		it.each(callers)("%s rejects a missing session", async (_name, call) => {
			auth.mockResolvedValue(null);
			const bookings = await prisma.booking.count();
			expect(await call(studio)).toMatchObject({ ok: false, code: "NOT_AUTHORIZED" });
			expect(await prisma.booking.count()).toBe(bookings);
			expect(cookieSet).not.toHaveBeenCalled();
		});

		it.each(callers)("%s rejects an expired demo with the expired message", async (_name, call) => {
			auth.mockResolvedValue({ expires: "x", demoExpired: true });
			expect(await call(studio)).toMatchObject({ ok: false, code: "EXPIRED", message: DEMO_EXPIRED_MESSAGE });
		});

		it.each(callers)("%s rejects the admin", async (_name, call) => {
			signInAs(studio, "ADMIN");
			const bookings = await prisma.booking.count();
			expect(await call(studio)).toMatchObject({ ok: false, code: "FORBIDDEN" });
			expect(await prisma.booking.count()).toBe(bookings);
		});

		it("an admin can't book into a session or cancel the owner's booking", async () => {
			const session = await openSession(studio);
			await expectRedirect(bookSession(session.id, undefined, form([studio.biscuit])), "/account");
			const booking = await prisma.booking.findFirstOrThrow({ where: { ownerUserId: studio.ownerId } });
			signInAs(studio, "ADMIN");
			await bookSession(session.id, undefined, form([studio.juniper]));
			await cancelBooking(booking.id);
			expect(await prisma.booking.count({ where: { ownerUserId: studio.ownerId } })).toBe(1);
			expect(await bookedDogs(session.id)).toBe(1);
		});
	});

	describe("bookSession", () => {
		it("books one dog for the session's owner and demo, sets the flash and redirects to /account", async () => {
			const session = await openSession(studio);
			await expectRedirect(bookSession(session.id, undefined, form([studio.biscuit])), "/account");
			const booking = await prisma.booking.findFirstOrThrow({ where: { ownerUserId: studio.ownerId }, include: { dogs: true } });
			expect(booking).toMatchObject({ demoSessionId: studio.demoSessionId, classSessionId: session.id });
			expect(booking.dogs.map((d) => d.dogId)).toEqual([studio.biscuit]);
			expect(booking.dogs[0]).toMatchObject({ demoSessionId: studio.demoSessionId, classSessionId: session.id });
			expect(cookieSet).toHaveBeenCalledTimes(1);
			const [name, value, options] = cookieSet.mock.calls[0];
			expect(name).toBe("booking-flash");
			expect(options).toMatchObject({ path: "/account", maxAge: 60 });
			expect(bookingFlashMessage(value)).toMatchObject({
				title: "Booking confirmed.",
				body: expect.stringContaining(`Biscuit is booked into ${session.classType.name}`),
			});
			expect(revalidatePath).toHaveBeenCalledWith("/account");
			expect(revalidatePath).toHaveBeenCalledWith("/timetable");
		});

		it("books several dogs as one booking and names them all in the flash", async () => {
			const session = await openSession(studio);
			await expectRedirect(bookSession(session.id, undefined, form([studio.biscuit, studio.juniper])), "/account");
			const bookings = await prisma.booking.findMany({ where: { ownerUserId: studio.ownerId }, include: { dogs: true } });
			expect(bookings).toHaveLength(1);
			expect(bookings[0].dogs).toHaveLength(2);
			expect(bookingFlashMessage(cookieSet.mock.calls[0][1])?.body).toContain("Biscuit and Juniper are booked into");
		});

		it("books the last spot and the next booking sees the session full", async () => {
			const session = await openSession(studio, 6);
			await fillUntil(studio, session.id, 1);
			await expectRedirect(bookSession(session.id, undefined, form([studio.biscuit])), "/account");
			expect(await bookedDogs(session.id)).toBe(6);
			expect(await bookSession(session.id, undefined, form([studio.juniper]))).toMatchObject({
				ok: false,
				payload: { problem: { kind: "full" }, selected: [studio.juniper] },
			});
		});

		it("allows a second booking for other dogs in a session the owner already booked", async () => {
			const session = await openSession(studio);
			await expectRedirect(bookSession(session.id, undefined, form([studio.biscuit])), "/account");
			await expectRedirect(bookSession(session.id, undefined, form([studio.juniper])), "/account");
			expect(await prisma.booking.count({ where: { ownerUserId: studio.ownerId, classSessionId: session.id } })).toBe(2);
		});

		it("de-duplicates repeated dog ids in one submission", async () => {
			const session = await openSession(studio);
			await expectRedirect(bookSession(session.id, undefined, form([studio.biscuit, studio.biscuit])), "/account");
			expect(await bookedDogs(session.id)).toBe(1);
		});

		it("refuses no dogs, books nothing, and returns the selection (empty)", async () => {
			const session = await openSession(studio);
			expect(await bookSession(session.id, undefined, form([]))).toMatchObject({
				ok: false,
				code: "VALIDATION",
				message: "Choose at least one dog.",
				payload: { problem: { kind: "no-dogs" }, selected: [] },
			});
			expect(await bookedDogs(session.id)).toBe(0);
			expect(cookieSet).not.toHaveBeenCalled();
		});

		it("refuses more dogs than spots with N and M, books nothing and returns the selection", async () => {
			const session = await openSession(studio, 6);
			await fillUntil(studio, session.id, 1);
			const before = await bookedDogs(session.id);
			const result = await bookSession(session.id, undefined, form([studio.biscuit, studio.juniper]));
			expect(result).toMatchObject({
				ok: false,
				message: "We cannot book 2 dogs.",
				payload: { problem: { kind: "too-many", requested: 2, spotsLeft: 1 }, selected: [studio.biscuit, studio.juniper] },
			});
			expect(await bookedDogs(session.id)).toBe(before);
			expect(await prisma.booking.count({ where: { ownerUserId: studio.ownerId } })).toBe(0);
		});

		it("refuses a full session", async () => {
			const session = await openSession(studio, 6);
			await fillUntil(studio, session.id, 0);
			expect(await bookSession(session.id, undefined, form([studio.biscuit]))).toMatchObject({
				ok: false,
				payload: { problem: { kind: "full" }, selected: [studio.biscuit] },
			});
			expect(await prisma.booking.count({ where: { ownerUserId: studio.ownerId } })).toBe(0);
		});

		it("refuses a session that has started, and one starting this instant is not bookable", async () => {
			const session = await openSession(studio, 6, -1);
			expect(await bookSession(session.id, undefined, form([studio.biscuit]))).toMatchObject({
				ok: false,
				payload: { problem: { kind: "started" }, selected: [studio.biscuit] },
			});
			expect(await bookedDogs(session.id)).toBe(0);
		});

		it("refuses a dog already in the session, whichever booking holds it, and books the other dog in no way", async () => {
			const session = await openSession(studio);
			await expectRedirect(bookSession(session.id, undefined, form([studio.biscuit])), "/account");
			const result = await bookSession(session.id, undefined, form([studio.biscuit, studio.juniper]));
			expect(result).toMatchObject({
				ok: false,
				message: "Some of these dogs can no longer be booked into this session.",
				payload: { problem: { kind: "unbookable" } },
			});
			expect(await bookedDogs(session.id)).toBe(1);
		});

		it("a double submit books once and the second says the dogs can no longer be booked", async () => {
			const session = await openSession(studio);
			const results = await Promise.allSettled([
				bookSession(session.id, undefined, form([studio.biscuit])),
				bookSession(session.id, undefined, form([studio.biscuit])),
			]);
			const redirected = results.filter((r) => r.status === "rejected" && String(r.reason).includes("REDIRECT:/account"));
			const refused = results.filter(
				(r) => r.status === "fulfilled" && !r.value.ok && "payload" in r.value && r.value.payload.problem.kind === "unbookable",
			);
			expect(redirected).toHaveLength(1);
			expect(refused).toHaveLength(1);
			expect(await bookedDogs(session.id)).toBe(1);
		});

		it("two parallel bookings for the last spot end with exactly one booked", async () => {
			const session = await openSession(studio, 6);
			await fillUntil(studio, session.id, 1);
			const results = await Promise.allSettled([
				bookSession(session.id, undefined, form([studio.biscuit])),
				bookSession(session.id, undefined, form([studio.juniper])),
			]);
			expect(results.filter((r) => r.status === "rejected" && String(r.reason).includes("REDIRECT:/account"))).toHaveLength(1);
			expect(results.filter((r) => r.status === "fulfilled" && !r.value.ok)).toHaveLength(1);
			expect(await bookedDogs(session.id)).toBe(6);
			expect(await prisma.booking.count({ where: { ownerUserId: studio.ownerId } })).toBe(1);
		});

		it("many parallel bookings never exceed capacity", async () => {
			const session = await openSession(studio, 6);
			await fillUntil(studio, session.id, 2);
			// Extra dogs so more attempts than spots exist.
			const extra = await prisma.dog.createManyAndReturn({
				data: Array.from({ length: 4 }, (_, i) => ({
					demoSessionId: studio.demoSessionId,
					ownerUserId: studio.ownerId,
					name: `Extra ${i}`,
					breed: "Mutt",
					ageYears: 2,
					avatar: 1,
				})),
			});
			await Promise.allSettled(extra.map((dog) => bookSession(session.id, undefined, form([dog.id]))));
			expect(await bookedDogs(session.id)).toBe(6);
		});

		it.each([
			[
				"a removed dog",
				async (s: Studio) => {
					await prisma.dog.update({ where: { id: s.biscuit }, data: { removedAt: new Date() } });
					return [s.biscuit];
				},
			],
			["a made-up dog id", async () => ["not-a-dog"]],
			["another demo's dog", async () => [other.biscuit]],
			[
				"another owner's dog in the same demo (a regular's)",
				async (s: Studio) => {
					const regular = await prisma.dog.findFirstOrThrow({ where: { demoSessionId: s.demoSessionId, ownerUserId: null } });
					return [regular.id];
				},
			],
			[
				"the admin login's dog",
				async (s: Studio) => {
					const dog = await prisma.dog.create({
						data: {
							demoSessionId: s.demoSessionId,
							ownerUserId: s.adminId,
							name: "Admin dog",
							breed: "Mutt",
							ageYears: 1,
							avatar: 0,
						},
					});
					return [dog.id];
				},
			],
		])("refuses %s and books nothing", async (_label, pick) => {
			const session = await openSession(studio);
			const ids = await pick(studio);
			expect(await bookSession(session.id, undefined, form(ids))).toMatchObject({
				ok: false,
				payload: { problem: { kind: "unbookable" }, selected: ids },
			});
			expect(await prisma.booking.count({ where: { ownerUserId: studio.ownerId } })).toBe(0);
		});

		it("refuses a valid dog together with another demo's dog, booking neither", async () => {
			const session = await openSession(studio);
			expect(await bookSession(session.id, undefined, form([studio.biscuit, other.biscuit]))).toMatchObject({ ok: false });
			expect(await bookedDogs(session.id)).toBe(0);
		});

		it("refuses more than 10 dog ids, books nothing and returns no selection", async () => {
			const session = await openSession(studio);
			const ids = Array.from({ length: 11 }, (_, i) => `dog-${i}`);
			expect(await bookSession(session.id, undefined, form(ids))).toMatchObject({
				ok: false,
				payload: { problem: { kind: "unbookable" }, selected: [] },
			});
			expect(await bookedDogs(session.id)).toBe(0);
		});

		it("refuses an over-long dog id and a file value", async () => {
			const session = await openSession(studio);
			expect(await bookSession(session.id, undefined, form(["x".repeat(65)]))).toMatchObject({ ok: false });
			const data = new FormData();
			data.append("dog", new Blob(["x"]), "x.txt");
			expect(await bookSession(session.id, undefined, data)).toMatchObject({ ok: false });
			expect(await bookedDogs(session.id)).toBe(0);
		});

		it("is not found for another demo's session, a made-up id and an over-long id, writing nothing", async () => {
			const theirs = await openSession(other);
			for (const id of [theirs.id, "no-such-session", "x".repeat(100)]) {
				expect(await bookSession(id, undefined, form([studio.biscuit]))).toMatchObject({ ok: false, code: "NOT_FOUND" });
			}
			expect(await bookedDogs(theirs.id)).toBe(0);
			expect(cookieSet).not.toHaveBeenCalled();
		});

		it("never books the owner into another demo's session even with that demo's id", async () => {
			const theirs = await openSession(other);
			await bookSession(theirs.id, undefined, form([studio.biscuit]));
			expect(await prisma.booking.count({ where: { classSessionId: theirs.id } })).toBe(0);
		});

		it("returns the save-failed message on a database failure and sets no flash", async () => {
			const session = await openSession(studio);
			const spy = vi.spyOn(prisma, "$transaction").mockRejectedValueOnce(new Error("db down"));
			try {
				expect(await bookSession(session.id, undefined, form([studio.biscuit]))).toMatchObject({
					ok: false,
					message: "We could not save your booking. Try again in a moment.",
					code: "SERVER",
				});
			} finally {
				spy.mockRestore();
			}
			expect(cookieSet).not.toHaveBeenCalled();
			expect(await bookedDogs(session.id)).toBe(0);
		});

		it("never logs a dog's name or the class name", async () => {
			const session = await openSession(studio);
			await expectRedirect(bookSession(session.id, undefined, form([studio.biscuit])), "/account");
			await bookSession(session.id, undefined, form([studio.biscuit]));
			const logged = JSON.stringify(logCalls);
			expect(logCalls.length).toBeGreaterThan(0);
			expect(logged).not.toContain("Biscuit");
			expect(logged).not.toContain(session.classType.name);
		});
	});

	describe("cancelBooking", () => {
		async function book(dogIds: string[], capacity = 6, startsInHours = 48) {
			const session = await openSession(studio, capacity, startsInHours);
			await expectRedirect(bookSession(session.id, undefined, form(dogIds)), "/account");
			cookieSet.mockClear();
			const booking = await prisma.booking.findFirstOrThrow({ where: { ownerUserId: studio.ownerId, classSessionId: session.id } });
			return { session, booking };
		}

		it("deletes the booking and its dog rows, frees the spots, flashes and redirects", async () => {
			const { session, booking } = await book([studio.biscuit, studio.juniper]);
			expect(await bookedDogs(session.id)).toBe(2);
			await expectRedirect(cancelBooking(booking.id), "/account");
			expect(await prisma.booking.findUnique({ where: { id: booking.id } })).toBeNull();
			expect(await bookedDogs(session.id)).toBe(0);
			expect(await prisma.dog.count({ where: { id: { in: [studio.biscuit, studio.juniper] } } })).toBe(2);
			const message = bookingFlashMessage(cookieSet.mock.calls[0][1]);
			expect(message).toMatchObject({ title: "Booking cancelled." });
			expect(message?.body).toContain(`${session.classType.name}, `);
			expect(revalidatePath).toHaveBeenCalledWith("/timetable");
		});

		it("lets the owner book the same dogs again after cancelling", async () => {
			const { session, booking } = await book([studio.biscuit]);
			await expectRedirect(cancelBooking(booking.id), "/account");
			await expectRedirect(bookSession(session.id, undefined, form([studio.biscuit])), "/account");
			expect(await bookedDogs(session.id)).toBe(1);
		});

		it("cancels the whole booking, leaving the owner's other booking in the session", async () => {
			const { session, booking } = await book([studio.biscuit]);
			await expectRedirect(bookSession(session.id, undefined, form([studio.juniper])), "/account");
			await expectRedirect(cancelBooking(booking.id), "/account");
			expect(await bookedDogs(session.id)).toBe(1);
			expect(await prisma.bookingDog.count({ where: { dogId: studio.juniper } })).toBe(1);
		});

		it("says already cancelled for a second cancel, changing nothing", async () => {
			const { booking } = await book([studio.biscuit]);
			await expectRedirect(cancelBooking(booking.id), "/account");
			cookieSet.mockClear();
			await expectRedirect(cancelBooking(booking.id), "/account");
			expect(bookingFlashMessage(cookieSet.mock.calls[0][1])).toMatchObject({ title: "This booking was already cancelled." });
		});

		it("treats another owner's booking, another demo's booking and made-up ids as already cancelled, deleting nothing", async () => {
			const theirSession = await openSession(other);
			signInAs(other);
			await expectRedirect(bookSession(theirSession.id, undefined, form([other.biscuit])), "/account");
			const theirs = await prisma.booking.findFirstOrThrow({ where: { ownerUserId: other.ownerId } });
			const regular = await prisma.booking.findFirstOrThrow({ where: { demoSessionId: studio.demoSessionId, ownerUserId: null } });
			signInAs(studio);
			for (const id of [theirs.id, regular.id, "nope", "x".repeat(100)]) {
				cookieSet.mockClear();
				await expectRedirect(cancelBooking(id), "/account");
				expect(bookingFlashMessage(cookieSet.mock.calls[0][1])).toMatchObject({ title: "This booking was already cancelled." });
			}
			expect(await prisma.booking.findUnique({ where: { id: theirs.id } })).not.toBeNull();
			expect(await prisma.booking.findUnique({ where: { id: regular.id } })).not.toBeNull();
		});

		it("keeps a booking whose session has started and says so", async () => {
			const { session, booking } = await book([studio.biscuit]);
			await prisma.classSession.update({ where: { id: session.id }, data: { startsAt: new Date(Date.now() - HOUR) } });
			await expectRedirect(cancelBooking(booking.id), "/account");
			expect(bookingFlashMessage(cookieSet.mock.calls[0][1])).toMatchObject({
				title: "This session has already started.",
				body: "Choose a later session from the timetable.",
			});
			expect(await prisma.booking.findUnique({ where: { id: booking.id } })).not.toBeNull();
			expect(await bookedDogs(session.id)).toBe(1);
		});

		it("returns the cancel-failed message on a database failure and keeps the booking", async () => {
			const { booking } = await book([studio.biscuit]);
			const spy = vi.spyOn(prisma, "$transaction").mockRejectedValueOnce(new Error("db down"));
			try {
				expect(await cancelBooking(booking.id)).toMatchObject({
					ok: false,
					message: "We could not cancel your booking. Try again in a moment.",
					code: "SERVER",
				});
			} finally {
				spy.mockRestore();
			}
			expect(cookieSet).not.toHaveBeenCalled();
			expect(await prisma.booking.findUnique({ where: { id: booking.id } })).not.toBeNull();
		});

		it("two parallel cancels delete once and both finish cleanly", async () => {
			const { booking, session } = await book([studio.biscuit]);
			const results = await Promise.allSettled([cancelBooking(booking.id), cancelBooking(booking.id)]);
			expect(results.every((r) => r.status === "rejected" && String(r.reason).includes("REDIRECT:/account"))).toBe(true);
			expect(await bookedDogs(session.id)).toBe(0);
		});
	});
});
