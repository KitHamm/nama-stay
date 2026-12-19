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
const { createDog, updateDog, removeDog } = await import("@/app/actions/dogs");
const { DEMO_EXPIRED_MESSAGE } = await import("@/lib/auth/messages");
const { resetDatabase } = await import("../../../utils/db");

const GONE = "This dog is no longer on your account.";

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

const signInAs = (id: string, role: "OWNER" | "ADMIN", demoSessionId: string) =>
	auth.mockResolvedValue({ user: { id, role, demoSessionId } });

function form(over: Record<string, string> = {}) {
	const data = new FormData();
	const values = { name: "Rex", breed: "Labrador", ageYears: "3", notes: "", avatar: "2", ...over };
	for (const [key, value] of Object.entries(values)) data.set(key, value);
	return data;
}

async function addDogs(studio: Studio, count: number, over: { removedAt?: Date } = {}) {
	const base = Date.now();
	await prisma.dog.createMany({
		data: Array.from({ length: count }, (_, i) => ({
			demoSessionId: studio.demoSessionId,
			ownerUserId: studio.ownerId,
			name: `Filler ${i}`,
			breed: "Mutt",
			ageYears: 2,
			avatar: 1,
			createdAt: new Date(base + i),
			...over,
		})),
	});
}

const liveCount = (studio: Studio) => prisma.dog.count({ where: { ownerUserId: studio.ownerId, removedAt: null } });

describe("dog actions against the database", () => {
	let studio: Studio;

	beforeEach(async () => {
		vi.clearAllMocks();
		logCalls.length = 0;
		await resetDatabase();
		studio = await makeStudio("ip-1");
		// Start every test with no starter dogs or regulars, so counts are the test's own. Bookings go first: they hold dogs.
		await prisma.booking.deleteMany();
		await prisma.dog.deleteMany();
		signInAs(studio.ownerId, "OWNER", studio.demoSessionId);
	});

	describe("every action, before touching the database", () => {
		const callers: [string, () => Promise<unknown>][] = [
			["createDog", () => createDog(undefined, form())],
			["updateDog", () => updateDog("some-id", undefined, form())],
			["removeDog", () => removeDog("some-id")],
		];

		it.each(callers)("%s rejects a missing session", async (_name, call) => {
			auth.mockResolvedValue(null);
			expect(await call()).toMatchObject({ ok: false, code: "NOT_AUTHORIZED" });
			expect(await prisma.dog.count()).toBe(0);
			expect(cookieSet).not.toHaveBeenCalled();
		});

		it.each(callers)("%s rejects an expired demo with the expired message", async (_name, call) => {
			auth.mockResolvedValue({ expires: "x", demoExpired: true });
			expect(await call()).toMatchObject({ ok: false, code: "EXPIRED", message: DEMO_EXPIRED_MESSAGE });
		});

		it.each(callers)("%s rejects the admin", async (_name, call) => {
			signInAs(studio.adminId, "ADMIN", studio.demoSessionId);
			expect(await call()).toMatchObject({ ok: false, code: "FORBIDDEN" });
			expect(await prisma.dog.count()).toBe(0);
		});

		it("an admin can't update or remove the owner's dog", async () => {
			await addDogs(studio, 1);
			const dog = await prisma.dog.findFirstOrThrow();
			signInAs(studio.adminId, "ADMIN", studio.demoSessionId);
			await updateDog(dog.id, undefined, form({ name: "Hacked" }));
			await removeDog(dog.id);
			expect((await prisma.dog.findUniqueOrThrow({ where: { id: dog.id } })).name).toBe("Filler 0");
		});
	});

	describe("createDog", () => {
		it("saves the trimmed values for the session's owner and demo, flashes and redirects to /dogs", async () => {
			await expect(
				createDog(undefined, form({ name: "  Rex ", breed: " Labrador ", ageYears: " 3 ", notes: "  Likes sticks ", avatar: "5" })),
			).rejects.toThrow("REDIRECT:/dogs");
			const dogs = await prisma.dog.findMany();
			expect(dogs).toHaveLength(1);
			expect(dogs[0]).toMatchObject({
				name: "Rex",
				breed: "Labrador",
				ageYears: 3,
				notes: "Likes sticks",
				avatar: 5,
				ownerUserId: studio.ownerId,
				demoSessionId: studio.demoSessionId,
				removedAt: null,
				ownerName: null,
			});
			expect(cookieSet).toHaveBeenCalledTimes(1);
			const [name, value, options] = cookieSet.mock.calls[0];
			expect(name).toBe("dog-flash");
			expect(JSON.parse(value)).toEqual({ kind: "added", name: "Rex" });
			expect(options).toMatchObject({ path: "/dogs", maxAge: 60, httpOnly: false });
			expect(revalidatePath).toHaveBeenCalledWith("/dogs");
		});

		it("stores empty notes as null and accepts the boundaries (30-char name, age 0, 60-char breed, 500-char notes)", async () => {
			await expect(
				createDog(
					undefined,
					form({ name: "n".repeat(30), breed: "b".repeat(60), ageYears: "0", notes: "x".repeat(500), avatar: "7" }),
				),
			).rejects.toThrow("REDIRECT");
			await expect(createDog(undefined, form({ notes: "   " }))).rejects.toThrow("REDIRECT");
			const dogs = await prisma.dog.findMany({ orderBy: { createdAt: "asc" } });
			expect(dogs.map((d) => [d.ageYears, d.notes?.length ?? null, d.avatar])).toEqual([
				[0, 500, 7],
				[3, null, 2],
			]);
		});

		it("ignores any owner or demo supplied in the form: the session decides", async () => {
			const other = await makeStudio("ip-2");
			const data = form();
			data.set("ownerUserId", other.ownerId);
			data.set("demoSessionId", other.demoSessionId);
			await expect(createDog(undefined, data)).rejects.toThrow("REDIRECT");
			const dog = await prisma.dog.findFirstOrThrow({ where: { name: "Rex" } });
			expect(dog.ownerUserId).toBe(studio.ownerId);
			expect(dog.demoSessionId).toBe(studio.demoSessionId);
			expect(await prisma.dog.count({ where: { name: "Rex" } })).toBe(1);
		});

		it.each([
			["empty name", { name: "" }, "name", "Enter your dog's name."],
			["whitespace name", { name: "   " }, "name", "Enter your dog's name."],
			["31-character name", { name: "a".repeat(31) }, "name", "Use 30 characters or fewer."],
			["empty breed", { breed: "" }, "breed", "Enter a breed. 'Not sure' is fine."],
			["61-character breed", { breed: "a".repeat(61) }, "breed", "Use 60 characters or fewer."],
			["empty age", { ageYears: "" }, "ageYears", "Enter an age. Use 0 for under one year."],
			["age 31", { ageYears: "31" }, "ageYears", "Enter a whole number from 0 to 30."],
			["age two", { ageYears: "two" }, "ageYears", "Enter a whole number from 0 to 30."],
			["age 1.5", { ageYears: "1.5" }, "ageYears", "Enter a whole number from 0 to 30."],
			["501-character notes", { notes: "a".repeat(501) }, "notes", "Use 500 characters or fewer."],
			["tampered avatar 8", { avatar: "8" }, "avatar", "Pick one of the avatars."],
			["tampered avatar text", { avatar: "x" }, "avatar", "Pick one of the avatars."],
		])("returns the field error for %s and writes nothing", async (_label, over, field, message) => {
			const result = await createDog(undefined, form(over));
			expect(result).toMatchObject({ ok: false, code: "VALIDATION", fields: { [field]: message } });
			expect(await prisma.dog.count()).toBe(0);
			expect(cookieSet).not.toHaveBeenCalled();
		});

		it("returns the avatar error when the avatar field is missing altogether", async () => {
			const data = form();
			data.delete("avatar");
			expect(await createDog(undefined, data)).toMatchObject({ ok: false, fields: { avatar: expect.any(String) } });
			expect(await prisma.dog.count()).toBe(0);
		});

		it("allows the 10th dog", async () => {
			await addDogs(studio, 9);
			await expect(createDog(undefined, form())).rejects.toThrow("REDIRECT:/dogs");
			expect(await liveCount(studio)).toBe(10);
		});

		it("at 10 live dogs returns the cap message and creates nothing", async () => {
			await addDogs(studio, 10);
			const result = await createDog(undefined, form());
			expect(result).toMatchObject({ ok: false, message: "You can have up to 10 dogs. Remove one to add another." });
			expect(await liveCount(studio)).toBe(10);
			expect(cookieSet).not.toHaveBeenCalled();
		});

		it("doesn't count removed dogs toward the cap", async () => {
			await addDogs(studio, 9);
			await addDogs(studio, 3, { removedAt: new Date() });
			await expect(createDog(undefined, form())).rejects.toThrow("REDIRECT:/dogs");
			expect(await liveCount(studio)).toBe(10);
		});

		it("doesn't count another owner's dogs toward this owner's cap", async () => {
			const other = await makeStudio("ip-2");
			await addDogs(other, 10);
			await expect(createDog(undefined, form())).rejects.toThrow("REDIRECT:/dogs");
			expect(await liveCount(studio)).toBe(1);
		});

		it("two concurrent creates at 9 dogs end with exactly 10", async () => {
			await addDogs(studio, 9);
			const results = await Promise.allSettled(Array.from({ length: 2 }, () => createDog(undefined, form())));
			expect(await liveCount(studio)).toBe(10);
			const redirected = results.filter((r) => r.status === "rejected" && String(r.reason).includes("REDIRECT:/dogs"));
			const refused = results.filter((r) => r.status === "fulfilled" && !r.value.ok);
			expect(redirected).toHaveLength(1);
			expect(refused).toHaveLength(1);
		});

		it("many concurrent creates at 5 dogs never pass 10", async () => {
			await addDogs(studio, 5);
			await Promise.allSettled(Array.from({ length: 12 }, () => createDog(undefined, form())));
			expect(await liveCount(studio)).toBe(10);
		});

		it("returns the save-failed message on a database failure, without a flash", async () => {
			const spy = vi.spyOn(prisma, "$transaction").mockRejectedValueOnce(new Error("db down"));
			try {
				const result = await createDog(undefined, form());
				expect(result).toMatchObject({ ok: false, message: "We could not save your dog. Try again in a moment.", code: "SERVER" });
			} finally {
				spy.mockRestore();
			}
			expect(cookieSet).not.toHaveBeenCalled();
		});
	});

	describe("updateDog", () => {
		async function ownDog() {
			return prisma.dog.create({
				data: {
					demoSessionId: studio.demoSessionId,
					ownerUserId: studio.ownerId,
					name: "Biscuit",
					breed: "Beagle",
					ageYears: 6,
					avatar: 0,
					notes: "old",
				},
			});
		}

		it("changes the owner's live dog, flashes with the new name and redirects", async () => {
			const dog = await ownDog();
			await expect(
				updateDog(dog.id, undefined, form({ name: " Biscuit II ", ageYears: "7", notes: "", avatar: "4" })),
			).rejects.toThrow("REDIRECT:/dogs");
			const saved = await prisma.dog.findUniqueOrThrow({ where: { id: dog.id } });
			expect(saved).toMatchObject({ name: "Biscuit II", breed: "Labrador", ageYears: 7, notes: null, avatar: 4 });
			expect(JSON.parse(cookieSet.mock.calls[0][1])).toEqual({ kind: "updated", name: "Biscuit II" });
			expect(await prisma.dog.count()).toBe(1);
		});

		it("returns field errors, keeps the dog unchanged and sets no flash", async () => {
			const dog = await ownDog();
			const result = await updateDog(dog.id, undefined, form({ name: "" }));
			expect(result).toMatchObject({ ok: false, code: "VALIDATION", fields: { name: "Enter your dog's name." } });
			expect((await prisma.dog.findUniqueOrThrow({ where: { id: dog.id } })).name).toBe("Biscuit");
			expect(cookieSet).not.toHaveBeenCalled();
		});

		it("won't change another owner's dog in another demo", async () => {
			const other = await makeStudio("ip-2");
			const theirs = await prisma.dog.findFirstOrThrow({ where: { ownerUserId: other.ownerId } });
			const result = await updateDog(theirs.id, undefined, form({ name: "Mine now" }));
			expect(result).toMatchObject({ ok: false, message: GONE, code: "NOT_FOUND" });
			expect((await prisma.dog.findUniqueOrThrow({ where: { id: theirs.id } })).name).toBe(theirs.name);
		});

		it("won't change a dog of another owner in the same demo (the admin login's dog)", async () => {
			const adminDog = await prisma.dog.create({
				data: {
					demoSessionId: studio.demoSessionId,
					ownerUserId: studio.adminId,
					name: "Admin's",
					breed: "X",
					ageYears: 1,
					avatar: 0,
				},
			});
			expect(await updateDog(adminDog.id, undefined, form())).toMatchObject({ ok: false, message: GONE });
			expect((await prisma.dog.findUniqueOrThrow({ where: { id: adminDog.id } })).name).toBe("Admin's");
		});

		it("won't change a studio regular's dog (no owner login)", async () => {
			const regular = await prisma.dog.create({
				data: { demoSessionId: studio.demoSessionId, ownerName: "Pat", name: "Regular", breed: "X", ageYears: 1, avatar: 0 },
			});
			expect(await updateDog(regular.id, undefined, form())).toMatchObject({ ok: false, message: GONE });
			expect((await prisma.dog.findUniqueOrThrow({ where: { id: regular.id } })).name).toBe("Regular");
		});

		it("won't change a removed dog", async () => {
			const dog = await ownDog();
			await prisma.dog.update({ where: { id: dog.id }, data: { removedAt: new Date() } });
			expect(await updateDog(dog.id, undefined, form())).toMatchObject({ ok: false, message: GONE, code: "NOT_FOUND" });
			expect((await prisma.dog.findUniqueOrThrow({ where: { id: dog.id } })).name).toBe("Biscuit");
		});

		it("answers a missing id, an empty id and an over-long id the same way", async () => {
			for (const id of ["does-not-exist", "", "x".repeat(65), "x".repeat(10_000)]) {
				expect(await updateDog(id, undefined, form())).toMatchObject({ ok: false, message: GONE, code: "NOT_FOUND" });
			}
			expect(cookieSet).not.toHaveBeenCalled();
		});

		it("returns the save-failed message on a database failure", async () => {
			const dog = await ownDog();
			const spy = vi.spyOn(prisma.dog, "update").mockRejectedValueOnce(new Error("db down"));
			try {
				expect(await updateDog(dog.id, undefined, form())).toMatchObject({
					ok: false,
					message: "We could not save your dog. Try again in a moment.",
					code: "SERVER",
				});
			} finally {
				spy.mockRestore();
			}
		});
	});

	describe("removeDog", () => {
		async function ownDog(name = "Biscuit") {
			return prisma.dog.create({
				data: { demoSessionId: studio.demoSessionId, ownerUserId: studio.ownerId, name, breed: "Beagle", ageYears: 6, avatar: 0 },
			});
		}

		it("deletes the owner's live dog, flashes its name and redirects", async () => {
			const dog = await ownDog();
			const keep = await ownDog("Juniper");
			await expect(removeDog(dog.id)).rejects.toThrow("REDIRECT:/dogs");
			expect(await prisma.dog.findUnique({ where: { id: dog.id } })).toBeNull();
			expect(await prisma.dog.findUnique({ where: { id: keep.id } })).not.toBeNull();
			expect(JSON.parse(cookieSet.mock.calls[0][1])).toEqual({ kind: "removed", name: "Biscuit" });
		});

		it("answers a second removal of the same dog with 'no longer on your account'", async () => {
			const dog = await ownDog();
			await expect(removeDog(dog.id)).rejects.toThrow("REDIRECT");
			cookieSet.mockClear();
			expect(await removeDog(dog.id)).toMatchObject({ ok: false, message: GONE, code: "NOT_FOUND" });
			expect(cookieSet).not.toHaveBeenCalled();
		});

		it("deletes nothing for another owner's dog in another demo", async () => {
			const other = await makeStudio("ip-2");
			const before = await prisma.dog.count({ where: { ownerUserId: other.ownerId } });
			expect(before).toBeGreaterThan(0);
			const theirs = await prisma.dog.findFirstOrThrow({ where: { ownerUserId: other.ownerId } });
			expect(await removeDog(theirs.id)).toMatchObject({ ok: false, message: GONE });
			expect(await prisma.dog.count({ where: { ownerUserId: other.ownerId } })).toBe(before);
		});

		it("deletes nothing for a removed dog", async () => {
			const dog = await ownDog();
			await prisma.dog.update({ where: { id: dog.id }, data: { removedAt: new Date() } });
			expect(await removeDog(dog.id)).toMatchObject({ ok: false, message: GONE });
			expect(await prisma.dog.findUnique({ where: { id: dog.id } })).not.toBeNull();
		});

		it("answers a missing, empty or over-long id the same way", async () => {
			for (const id of ["nope", "", "y".repeat(65)]) expect(await removeDog(id)).toMatchObject({ ok: false, message: GONE });
		});

		describe("with bookings", () => {
			const HOUR = 3_600_000;

			async function sessionAt(hoursFromNow: number, skip = 0) {
				const sessions = await prisma.classSession.findMany({
					where: { demoSessionId: studio.demoSessionId },
					orderBy: { id: "asc" },
					skip,
					take: 1,
				});
				const startsAt = new Date(Date.now() + hoursFromNow * HOUR + (skip + 1) * 13 * 60_000);
				return prisma.classSession.update({
					where: { id: sessions[0].id },
					data: { startsAt, endsAt: new Date(startsAt.getTime() + HOUR), capacity: 6 },
				});
			}

			async function bookDogs(sessionId: string, dogIds: string[]) {
				return prisma.booking.create({
					data: {
						demoSessionId: studio.demoSessionId,
						classSessionId: sessionId,
						ownerUserId: studio.ownerId,
						dogs: {
							create: dogIds.map((dogId) => ({ dogId, demoSessionId: studio.demoSessionId, classSessionId: sessionId })),
						},
					},
				});
			}

			it("deletes a dog with only upcoming bookings, drops its rows and deletes a booking left empty", async () => {
				const dog = await ownDog();
				const session = await sessionAt(48);
				const booking = await bookDogs(session.id, [dog.id]);
				await expect(removeDog(dog.id)).rejects.toThrow("REDIRECT:/dogs");
				expect(await prisma.dog.findUnique({ where: { id: dog.id } })).toBeNull();
				expect(await prisma.bookingDog.count({ where: { classSessionId: session.id } })).toBe(0);
				expect(await prisma.booking.findUnique({ where: { id: booking.id } })).toBeNull();
			});

			it("keeps a shared booking for the other dog", async () => {
				const dog = await ownDog();
				const keep = await ownDog("Juniper");
				const session = await sessionAt(48);
				const booking = await bookDogs(session.id, [dog.id, keep.id]);
				await expect(removeDog(dog.id)).rejects.toThrow("REDIRECT:/dogs");
				const rows = await prisma.bookingDog.findMany({ where: { bookingId: booking.id } });
				expect(rows.map((r) => r.dogId)).toEqual([keep.id]);
				expect(await prisma.booking.findUnique({ where: { id: booking.id } })).not.toBeNull();
			});

			it("leaves other dogs' and the regulars' bookings alone", async () => {
				const dog = await ownDog();
				const session = await sessionAt(48);
				await bookDogs(session.id, [dog.id]);
				const before = await prisma.bookingDog.count({ where: { dog: { ownerUserId: null } } });
				await expect(removeDog(dog.id)).rejects.toThrow("REDIRECT:/dogs");
				expect(await prisma.bookingDog.count({ where: { dog: { ownerUserId: null } } })).toBe(before);
			});

			it("soft-deletes a dog with a past booking, keeping its past row and dropping its upcoming ones", async () => {
				const dog = await ownDog();
				const past = await sessionAt(-24, 0);
				const upcoming = await sessionAt(48, 1);
				await bookDogs(past.id, [dog.id]);
				const upcomingBooking = await bookDogs(upcoming.id, [dog.id]);
				await expect(removeDog(dog.id)).rejects.toThrow("REDIRECT:/dogs");
				const stored = await prisma.dog.findUniqueOrThrow({ where: { id: dog.id } });
				expect(stored.removedAt).not.toBeNull();
				expect(stored.name).toBe("Biscuit");
				expect(await prisma.bookingDog.count({ where: { dogId: dog.id, classSessionId: past.id } })).toBe(1);
				expect(await prisma.bookingDog.count({ where: { dogId: dog.id, classSessionId: upcoming.id } })).toBe(0);
				expect(await prisma.booking.findUnique({ where: { id: upcomingBooking.id } })).toBeNull();
			});

			it("does not count a soft-deleted dog toward the cap, and answers a second removal as gone", async () => {
				const dog = await ownDog();
				const past = await sessionAt(-24);
				await bookDogs(past.id, [dog.id]);
				await expect(removeDog(dog.id)).rejects.toThrow("REDIRECT:/dogs");
				expect(await removeDog(dog.id)).toMatchObject({ ok: false, code: "NOT_FOUND", message: GONE });
				expect(await liveCount(studio)).toBe(0);
			});
		});

		it("returns the save-failed message on a database failure and keeps the dog", async () => {
			const dog = await ownDog();
			// The removal runs in a transaction, so a failure anywhere in it is a rejected transaction.
			const spy = vi.spyOn(prisma, "$transaction").mockRejectedValueOnce(new Error("db down"));
			try {
				expect(await removeDog(dog.id)).toMatchObject({
					ok: false,
					message: "We could not save your dog. Try again in a moment.",
					code: "SERVER",
				});
			} finally {
				spy.mockRestore();
			}
			expect(await prisma.dog.findUnique({ where: { id: dog.id } })).not.toBeNull();
		});
	});

	describe("logging", () => {
		it("never logs a dog's name, breed or notes", async () => {
			const name = "SecretNameZed";
			const breed = "SecretBreedZed";
			const notes = "SecretNotesZed";
			await expect(createDog(undefined, form({ name, breed, notes }))).rejects.toThrow("REDIRECT");
			const dog = await prisma.dog.findFirstOrThrow();
			await expect(updateDog(dog.id, undefined, form({ name, breed, notes }))).rejects.toThrow("REDIRECT");
			await updateDog(dog.id, undefined, form({ name: "", breed, notes }));
			const spy = vi.spyOn(prisma.dog, "update").mockRejectedValueOnce(new Error("db down"));
			await updateDog(dog.id, undefined, form({ name, breed, notes }));
			spy.mockRestore();
			await expect(removeDog(dog.id)).rejects.toThrow("REDIRECT");
			expect(logCalls.length).toBeGreaterThan(0);
			const dump = JSON.stringify(logCalls);
			for (const secret of [name, breed, notes]) expect(dump).not.toContain(secret);
		});
	});
});
