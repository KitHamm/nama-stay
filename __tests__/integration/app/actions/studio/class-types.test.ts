import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { auth, revalidatePath } = vi.hoisted(() => ({ auth: vi.fn(), revalidatePath: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/auth", () => ({ auth }));
vi.mock("next-auth", () => ({ CredentialsSignin: class CredentialsSignin extends Error {} }));
vi.mock("next/cache", () => ({ revalidatePath }));
vi.mock("next/navigation", () => ({
	redirect: (to: string) => {
		throw new Error(`REDIRECT:${to}`);
	},
}));
vi.mock("@kithamm/logger", () => ({ createLogger: () => ({ info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() }) }));

const { prisma } = await import("@/lib/prisma");
const { createClassType, updateClassType, removeClassType } = await import("@/app/actions/studio/class-types");
const { createSlot, removeSlot } = await import("@/app/actions/studio/slots");
const { DEMO_EXPIRED_MESSAGE } = await import("@/lib/auth/messages");
const { resetDatabase } = await import("../../../../utils/db");
const { NOW, makeStudio, sessionFor, formData, classTypeValues, bookDogs, clearUpcomingBookings } =
	await import("../../../../utils/studio");
type Studio = Awaited<ReturnType<typeof makeStudio>>;

const typeForm = (over: Record<string, string | undefined> = {}) => formData(classTypeValues(over));
const classTypesOf = (studio: Studio, live = true) =>
	prisma.classType.findMany({
		where: { demoSessionId: studio.demoSessionId, ...(live ? { archivedAt: null } : {}) },
		orderBy: { position: "asc" },
	});
const puppy = (studio: Studio) =>
	prisma.classType.findUniqueOrThrow({ where: { demoSessionId_slug: { demoSessionId: studio.demoSessionId, slug: "puppy-flow" } } });

describe("class type actions against the database", () => {
	let mine: Studio;
	let other: Studio;

	beforeEach(async () => {
		vi.clearAllMocks();
		await resetDatabase();
		vi.useFakeTimers({ toFake: ["Date"] });
		vi.setSystemTime(NOW);
		mine = await makeStudio("ip-1");
		other = await makeStudio("ip-2");
		auth.mockResolvedValue(sessionFor(mine, "ADMIN"));
	});
	afterEach(() => vi.useRealTimers());

	describe("access, before any database work", () => {
		const callers: [string, () => Promise<unknown>][] = [
			["createClassType", () => createClassType(undefined, typeForm())],
			["updateClassType", () => updateClassType("some-id", undefined, typeForm())],
			["removeClassType", () => removeClassType("some-id")],
		];
		const situations: [string, () => void, string][] = [
			["no session", () => auth.mockResolvedValue(null), "NOT_AUTHORIZED"],
			["an owner", () => auth.mockResolvedValue(sessionFor(mine, "OWNER")), "FORBIDDEN"],
			["an expired demo", () => auth.mockResolvedValue({ demoExpired: true }), "EXPIRED"],
		];
		for (const [action, call] of callers) {
			for (const [who, setUp, code] of situations) {
				it(`${action} refuses ${who} with ${code} and touches nothing`, async () => {
					setUp();
					const transaction = vi.spyOn(prisma, "$transaction");
					const before = await classTypesOf(mine, false);
					expect(await call()).toMatchObject({ ok: false, code });
					expect(transaction).not.toHaveBeenCalled();
					expect(await classTypesOf(mine, false)).toEqual(before);
					expect(revalidatePath).not.toHaveBeenCalled();
					transaction.mockRestore();
				});
			}
		}
		it("shows the demo-expired message", async () => {
			auth.mockResolvedValue({ demoExpired: true });
			expect(await removeClassType("x")).toMatchObject({ message: DEMO_EXPIRED_MESSAGE });
		});
	});

	describe("createClassType", () => {
		it("saves nothing and returns field errors for invalid input", async () => {
			const result = await createClassType(undefined, typeForm({ name: "", capacity: "99", durationMinutes: "7" }));
			expect(result).toMatchObject({ ok: false, code: "VALIDATION" });
			expect(result).toHaveProperty("fields.name");
			expect(result).toHaveProperty("fields.capacity");
			expect(result).toHaveProperty("fields.durationMinutes");
			expect(await classTypesOf(mine)).toHaveLength(4);
			expect(revalidatePath).not.toHaveBeenCalled();
		});

		it("adds a live class type with a generated slug, placeholder image, last position and no sessions", async () => {
			const before = await classTypesOf(mine);
			const result = await createClassType(undefined, typeForm({ ownerNote: "Bring a mat." }));
			expect(result).toMatchObject({ ok: true, message: "Class type added." });
			const created = await prisma.classType.findFirstOrThrow({
				where: { demoSessionId: mine.demoSessionId, name: "Sunrise Stretch" },
			});
			expect(created).toMatchObject({
				slug: "sunrise-stretch",
				archivedAt: null,
				imagePath: "/images/classes/senior-dog-gentle-stretch.webp",
				imageAlt: "A dog stretching on a yoga mat",
				whoFor: "",
				ownerNote: "Bring a mat.",
				ownerAttends: false,
				durationMinutes: 45,
				capacity: 8,
			});
			expect(created.position).toBe(Math.max(...before.map((c) => c.position)) + 1);
			expect(await prisma.classSession.count({ where: { classTypeId: created.id } })).toBe(0);
			expect(await prisma.weeklySlot.count({ where: { classTypeId: created.id } })).toBe(0);
			expect(revalidatePath).toHaveBeenCalledWith("/classes");
			expect(revalidatePath).toHaveBeenCalledWith("/admin/classes");
		});

		it("stores the owner-attends checkbox when on", async () => {
			const data = typeForm();
			data.set("ownerAttends", "on");
			await createClassType(undefined, data);
			expect(
				(await prisma.classType.findFirstOrThrow({ where: { demoSessionId: mine.demoSessionId, name: "Sunrise Stretch" } }))
					.ownerAttends,
			).toBe(true);
		});

		it("adds nothing to another demo or the template", async () => {
			await createClassType(undefined, typeForm());
			expect(await classTypesOf(other)).toHaveLength(4);
		});

		it("refuses a duplicate name, ignoring case and spaces, naming the field, and saves nothing", async () => {
			for (const name of ["Puppy Flow", "puppy flow", "  PUPPY FLOW  "]) {
				const result = await createClassType(undefined, typeForm({ name }));
				expect(result).toMatchObject({ ok: false, code: "CONFLICT" });
				expect(result).toHaveProperty("fields.name");
			}
			expect(await classTypesOf(mine)).toHaveLength(4);
		});

		it("allows a name an archived class type had, with a suffixed slug", async () => {
			await prisma.classType.update({ where: { id: (await puppy(mine)).id }, data: { archivedAt: new Date() } });
			const result = await createClassType(undefined, typeForm({ name: "Puppy Flow" }));
			expect(result.ok).toBe(true);
			const slugs = (await classTypesOf(mine, false)).map((c) => c.slug);
			expect(slugs).toContain("puppy-flow");
			expect(slugs).toContain("puppy-flow-2");
		});

		it("suffixes a slug taken by a differently spelled name", async () => {
			await createClassType(undefined, typeForm({ name: "Sunrise Stretch" }));
			await createClassType(undefined, typeForm({ name: "Sunrise-Stretch!" }));
			const slugs = (await classTypesOf(mine)).map((c) => c.slug);
			expect(slugs).toContain("sunrise-stretch");
			expect(slugs).toContain("sunrise-stretch-2");
		});

		it("refuses the 13th live class type and counts archived ones as free", async () => {
			for (let i = 0; i < 8; i++) expect((await createClassType(undefined, typeForm({ name: `Extra ${i}` }))).ok).toBe(true);
			expect(await classTypesOf(mine)).toHaveLength(12);
			const refused = await createClassType(undefined, typeForm({ name: "One too many" }));
			expect(refused).toMatchObject({ ok: false, code: "CONFLICT", message: expect.stringContaining("12") });
			expect(await classTypesOf(mine)).toHaveLength(12);
			await prisma.classType.update({ where: { id: (await puppy(mine)).id }, data: { archivedAt: new Date() } });
			expect((await createClassType(undefined, typeForm({ name: "One too many" }))).ok).toBe(true);
		});

		it("refuses a new class type once the demo holds 60 rows in total, archived included, and says removing won't help", async () => {
			const existing = await prisma.classType.count({ where: { demoSessionId: mine.demoSessionId } });
			await prisma.classType.createMany({
				data: Array.from({ length: 60 - existing }, (_, i) => ({
					demoSessionId: mine.demoSessionId,
					slug: `old-${i}`,
					name: `Old ${i}`,
					durationMinutes: 30,
					capacity: 6,
					blurb: "Old",
					whoFor: "",
					ownerNote: "",
					imagePath: "/x.jpg",
					imageAlt: "x",
					position: 100 + i,
					archivedAt: new Date(),
				})),
			});
			const refused = await createClassType(undefined, typeForm({ name: "Brand new" }));
			expect(refused).toMatchObject({ ok: false, code: "CONFLICT", message: expect.stringContaining("limit") });
			expect(refused).toMatchObject({ message: expect.not.stringContaining("Remove one") });
			expect(await prisma.classType.count({ where: { demoSessionId: mine.demoSessionId } })).toBe(60);
		});

		it("lets only one of several concurrent identical adds through", async () => {
			const results = await Promise.all(Array.from({ length: 4 }, () => createClassType(undefined, typeForm({ name: "Twin" }))));
			expect(results.filter((r) => r.ok)).toHaveLength(1);
			expect(await prisma.classType.count({ where: { demoSessionId: mine.demoSessionId, name: "Twin" } })).toBe(1);
		});

		it("cannot pass the cap with concurrent adds", async () => {
			for (let i = 0; i < 7; i++) await createClassType(undefined, typeForm({ name: `Fill ${i}` }));
			expect(await classTypesOf(mine)).toHaveLength(11);
			const results = await Promise.all(
				Array.from({ length: 4 }, (_, i) => createClassType(undefined, typeForm({ name: `Race ${i}` }))),
			);
			expect(results.filter((r) => r.ok)).toHaveLength(1);
			expect(await classTypesOf(mine)).toHaveLength(12);
		});
	});

	describe("updateClassType", () => {
		it("returns NOT_FOUND for a made-up id and for another demo's class type, changing nothing", async () => {
			const theirs = await puppy(other);
			const before = await puppy(other);
			for (const id of ["made-up-id", theirs.id]) {
				expect(await updateClassType(id, undefined, typeForm({ name: "Hijacked" }))).toMatchObject({
					ok: false,
					code: "NOT_FOUND",
				});
			}
			expect(await puppy(other)).toEqual(before);
			expect((await puppy(mine)).name).toBe("Puppy Flow");
		});

		it("returns NOT_FOUND for an archived class type", async () => {
			const type = await puppy(mine);
			await prisma.classType.update({ where: { id: type.id }, data: { archivedAt: new Date() } });
			expect(await updateClassType(type.id, undefined, typeForm({ name: "Back again" }))).toMatchObject({
				ok: false,
				code: "NOT_FOUND",
			});
		});

		it("saves nothing for invalid input", async () => {
			const type = await puppy(mine);
			const result = await updateClassType(type.id, undefined, typeForm({ name: "New name", blurb: "" }));
			expect(result).toMatchObject({ ok: false, code: "VALIDATION" });
			expect(await puppy(mine)).toEqual(type);
		});

		it("updates the text fields, which sessions show through their class type", async () => {
			const type = await puppy(mine);
			const data = typeForm({
				name: "Puppy Flow Plus",
				blurb: "New blurb",
				whoFor: "Pups",
				ownerNote: "Note",
				durationMinutes: String(type.durationMinutes),
				capacity: String(type.capacity),
			});
			data.set("ownerAttends", "on");
			expect(await updateClassType(type.id, undefined, data)).toMatchObject({ ok: true, message: "Class type saved." });
			expect(await puppy(mine)).toMatchObject({
				name: "Puppy Flow Plus",
				blurb: "New blurb",
				whoFor: "Pups",
				ownerNote: "Note",
				ownerAttends: true,
			});
			const session = await prisma.classSession.findFirstOrThrow({ where: { classTypeId: type.id }, include: { classType: true } });
			expect(session.classType.name).toBe("Puppy Flow Plus");
			expect(revalidatePath).toHaveBeenCalledWith("/timetable");
		});

		it("accepts its own name unchanged or in another case", async () => {
			const type = await puppy(mine);
			const same = { durationMinutes: String(type.durationMinutes), capacity: String(type.capacity) };
			expect((await updateClassType(type.id, undefined, typeForm({ name: "Puppy Flow", ...same }))).ok).toBe(true);
			expect((await updateClassType(type.id, undefined, typeForm({ name: "PUPPY FLOW", ...same }))).ok).toBe(true);
		});

		it("refuses another live class type's name but not an archived one's", async () => {
			const type = await puppy(mine);
			const dogaType = await prisma.classType.findFirstOrThrow({ where: { demoSessionId: mine.demoSessionId, slug: "doga" } });
			const same = { durationMinutes: String(type.durationMinutes), capacity: String(type.capacity) };
			const refused = await updateClassType(type.id, undefined, typeForm({ name: dogaType.name.toLowerCase(), ...same }));
			expect(refused).toMatchObject({ ok: false, code: "CONFLICT" });
			expect(refused).toHaveProperty("fields.name");
			await prisma.classType.update({ where: { id: dogaType.id }, data: { archivedAt: new Date() } });
			expect((await updateClassType(type.id, undefined, typeForm({ name: dogaType.name, ...same }))).ok).toBe(true);
		});

		it("applies capacity to every upcoming session, booked or not, and not to past ones", async () => {
			const type = await puppy(mine);
			expect(
				await updateClassType(
					type.id,
					undefined,
					typeForm({ name: type.name, capacity: "20", durationMinutes: String(type.durationMinutes) }),
				),
			).toMatchObject({ ok: true });
			const sessions = await prisma.classSession.findMany({ where: { classTypeId: type.id } });
			const upcoming = sessions.filter((s) => s.startsAt > NOW);
			const past = sessions.filter((s) => s.startsAt <= NOW);
			expect(upcoming.length).toBeGreaterThan(0);
			expect(past.length).toBeGreaterThan(0);
			expect(upcoming.every((s) => s.capacity === 20)).toBe(true);
			expect(past.every((s) => s.capacity === type.capacity)).toBe(true);
			expect(await prisma.classType.findUniqueOrThrow({ where: { id: type.id } })).toMatchObject({ capacity: 20 });
		});

		it("does not touch another demo's sessions or the same class type there", async () => {
			const type = await puppy(mine);
			await updateClassType(
				type.id,
				undefined,
				typeForm({ name: type.name, capacity: "3", durationMinutes: String(type.durationMinutes) }),
			);
			const theirs = await puppy(other);
			expect(theirs.capacity).toBe(type.capacity);
			expect(await prisma.classSession.count({ where: { demoSessionId: other.demoSessionId, capacity: 3 } })).toBe(0);
		});

		describe("capacity below the dogs booked", () => {
			async function lowestBookedTarget(type: { id: string }) {
				const sessions = await clearUpcomingBookings(mine, type.id);
				return sessions;
			}

			it("is refused as a whole, naming the session with the most dogs, changing nothing", async () => {
				const type = await puppy(mine);
				const [a, b, c] = await lowestBookedTarget(type);
				await bookDogs(mine, a.id, 2, "A");
				await bookDogs(mine, b.id, 5, "B");
				await bookDogs(mine, c.id, 3, "C");
				const sessionsBefore = await prisma.classSession.findMany({ where: { classTypeId: type.id }, orderBy: { id: "asc" } });
				const result = await updateClassType(
					type.id,
					undefined,
					typeForm({ name: "Renamed", capacity: "4", durationMinutes: "95", blurb: "changed" }),
				);
				expect(result).toMatchObject({ ok: false, code: "CONFLICT" });
				const capacityMessage = (result as unknown as { fields: { capacity: string } }).fields.capacity;
				expect(capacityMessage).toMatch(/^\w{3} \d{1,2} \w{3}, \d{2}:\d{2} has 5 dogs booked; capacity can't go below 5\.$/);
				expect(await puppy(mine)).toEqual(type);
				expect(await prisma.classSession.findMany({ where: { classTypeId: type.id }, orderBy: { id: "asc" } })).toEqual(
					sessionsBefore,
				);
			});

			it("names the earliest session when two tie", async () => {
				const type = await puppy(mine);
				const [a, b] = await lowestBookedTarget(type);
				await bookDogs(mine, a.id, 4, "A");
				await bookDogs(mine, b.id, 4, "B");
				const result = await updateClassType(
					type.id,
					undefined,
					typeForm({ name: type.name, capacity: "3", durationMinutes: String(type.durationMinutes) }),
				);
				const message = (result as unknown as { fields: { capacity: string } }).fields.capacity;
				const { capacityBelowBookedMessage } = await import("@/lib/admin/studio-rules");
				expect(message).toBe(capacityBelowBookedMessage(a.startsAt, 4));
			});

			it("allows exactly the number booked", async () => {
				const type = await puppy(mine);
				const [a] = await lowestBookedTarget(type);
				await bookDogs(mine, a.id, 5);
				const result = await updateClassType(
					type.id,
					undefined,
					typeForm({ name: type.name, capacity: "5", durationMinutes: String(type.durationMinutes) }),
				);
				expect(result.ok).toBe(true);
			});

			it("ignores bookings in past sessions", async () => {
				const type = await puppy(mine);
				await clearUpcomingBookings(mine, type.id);
				const past = await prisma.classSession.findFirstOrThrow({ where: { classTypeId: type.id, startsAt: { lte: NOW } } });
				expect(await prisma.bookingDog.count({ where: { classSessionId: past.id } })).toBeGreaterThan(0);
				const result = await updateClassType(
					type.id,
					undefined,
					typeForm({ name: type.name, capacity: "1", durationMinutes: String(type.durationMinutes) }),
				);
				expect(result.ok).toBe(true);
			});

			it("sees a booking committed just before the edit's locks (a session booked a moment earlier counts)", async () => {
				const type = await puppy(mine);
				const [a] = await lowestBookedTarget(type);
				let pending: Promise<unknown> = Promise.resolve();
				await prisma.$transaction(async (tx) => {
					await tx.$queryRaw`SELECT 1 FROM "ClassSession" WHERE id = ${a.id} FOR UPDATE`;
					// The edit passes its checks, then waits on the session row this transaction holds.
					pending = updateClassType(
						type.id,
						undefined,
						typeForm({ name: type.name, capacity: "2", durationMinutes: String(type.durationMinutes) }),
					);
					await new Promise((resolve) => setTimeout(resolve, 400));
					const booking = await tx.booking.create({ data: { demoSessionId: mine.demoSessionId, classSessionId: a.id } });
					for (let i = 0; i < 3; i++) {
						const dog = await tx.dog.create({
							data: {
								demoSessionId: mine.demoSessionId,
								ownerName: `Late ${i}`,
								name: `Late ${i}`,
								breed: "Mutt",
								ageYears: 1,
								avatar: 1,
							},
						});
						await tx.bookingDog.create({
							data: { demoSessionId: mine.demoSessionId, bookingId: booking.id, classSessionId: a.id, dogId: dog.id },
						});
					}
				});
				const result = (await pending) as { ok: boolean; code?: string };
				expect(result).toMatchObject({ ok: false, code: "CONFLICT" });
				expect((await puppy(mine)).capacity).toBe(type.capacity);
			});
		});

		describe("duration", () => {
			it("changes the end of upcoming unbooked sessions only; booked and past sessions keep theirs", async () => {
				const type = await puppy(mine);
				const [target] = await clearUpcomingBookings(mine, type.id);
				await bookDogs(mine, target.id, 1);
				const before = await prisma.classSession.findMany({
					where: { classTypeId: type.id },
					include: { _count: { select: { bookingDogs: true } } },
				});
				const newDuration = type.durationMinutes + 20;
				const result = await updateClassType(
					type.id,
					undefined,
					typeForm({ name: type.name, capacity: String(type.capacity), durationMinutes: String(newDuration) }),
				);
				expect(result.ok).toBe(true);
				const after = await prisma.classSession.findMany({ where: { classTypeId: type.id } });
				expect(after).toHaveLength(before.length);
				let changed = 0;
				for (const row of before) {
					const now = after.find((s) => s.id === row.id)!;
					const isUpcomingUnbooked = row.startsAt > NOW && row._count.bookingDogs === 0;
					if (isUpcomingUnbooked) {
						expect(now.endsAt.getTime() - now.startsAt.getTime()).toBe(newDuration * 60_000);
						changed++;
					} else {
						expect(now.endsAt).toEqual(row.endsAt);
					}
					expect(now.startsAt).toEqual(row.startsAt);
				}
				expect(changed).toBeGreaterThan(0);
				expect((await puppy(mine)).durationMinutes).toBe(newDuration);
			});

			it("is refused when a live slot of the class would end after midnight", async () => {
				const type = await puppy(mine);
				const instructor = await prisma.instructor.findFirstOrThrow({ where: { demoSessionId: mine.demoSessionId } });
				const created = await createSlot(
					undefined,
					formData({ weekday: "SATURDAY", startTime: "21:00", classTypeId: type.id, instructorId: instructor.id }),
				);
				expect(created.ok).toBe(true);
				const result = await updateClassType(
					type.id,
					undefined,
					typeForm({ name: type.name, capacity: String(type.capacity), durationMinutes: "180" }),
				);
				expect(result).toMatchObject({ ok: false, code: "CONFLICT" });
				expect(result).toHaveProperty("fields.durationMinutes");
				expect((await puppy(mine)).durationMinutes).toBe(type.durationMinutes);
			});

			it("ignores archived slots for the midnight rule", async () => {
				const type = await puppy(mine);
				const instructor = await prisma.instructor.findFirstOrThrow({ where: { demoSessionId: mine.demoSessionId } });
				await createSlot(
					undefined,
					formData({ weekday: "SATURDAY", startTime: "21:00", classTypeId: type.id, instructorId: instructor.id }),
				);
				await prisma.weeklySlot.updateMany({
					where: { demoSessionId: mine.demoSessionId, startTime: "21:00" },
					data: { archivedAt: new Date() },
				});
				const result = await updateClassType(
					type.id,
					undefined,
					typeForm({ name: type.name, capacity: String(type.capacity), durationMinutes: "180" }),
				);
				expect(result.ok).toBe(true);
			});
		});
	});

	describe("removeClassType", () => {
		it("returns NOT_FOUND for a made-up id and another demo's class type", async () => {
			const theirs = await puppy(other);
			for (const id of ["made-up-id", theirs.id]) {
				expect(await removeClassType(id)).toMatchObject({ ok: false, code: "NOT_FOUND" });
			}
			expect((await classTypesOf(other)).map((c) => c.id)).toContain(theirs.id);
		});

		it("is refused while a live slot uses it, with the message to remove its sessions first", async () => {
			const type = await puppy(mine);
			const result = await removeClassType(type.id);
			expect(result).toMatchObject({ ok: false, code: "CONFLICT", message: expect.stringMatching(/remove or change its sessions/i) });
			expect((await puppy(mine)).archivedAt).toBeNull();
		});

		it("deletes a class type that nothing references", async () => {
			await createClassType(undefined, typeForm());
			const created = await prisma.classType.findFirstOrThrow({
				where: { demoSessionId: mine.demoSessionId, name: "Sunrise Stretch" },
			});
			const result = await removeClassType(created.id);
			expect(result).toMatchObject({ ok: true, message: "Sunrise Stretch has been removed." });
			expect(await prisma.classType.findUnique({ where: { id: created.id } })).toBeNull();
		});

		it("archives a class type whose slots are all archived and sessions remain", async () => {
			const type = await puppy(mine);
			await prisma.weeklySlot.updateMany({ where: { classTypeId: type.id }, data: { archivedAt: new Date() } });
			const sessions = await prisma.classSession.count({ where: { classTypeId: type.id } });
			expect(await removeClassType(type.id)).toMatchObject({ ok: true });
			const row = await prisma.classType.findUniqueOrThrow({ where: { id: type.id } });
			expect(row.archivedAt).not.toBeNull();
			expect(await prisma.classSession.count({ where: { classTypeId: type.id } })).toBe(sessions);
		});

		it("archives rather than deletes when an archived slot and its kept booked session reference it", async () => {
			await createClassType(undefined, typeForm());
			const created = await prisma.classType.findFirstOrThrow({
				where: { demoSessionId: mine.demoSessionId, name: "Sunrise Stretch" },
			});
			const instructor = await prisma.instructor.findFirstOrThrow({ where: { demoSessionId: mine.demoSessionId } });
			await createSlot(
				undefined,
				formData({ weekday: "SATURDAY", startTime: "08:00", classTypeId: created.id, instructorId: instructor.id }),
			);
			const [session] = await prisma.classSession.findMany({ where: { classTypeId: created.id }, orderBy: { startsAt: "asc" } });
			await bookDogs(mine, session.id, 1);
			const slot = await prisma.weeklySlot.findFirstOrThrow({ where: { classTypeId: created.id } });
			expect(await removeSlot(slot.id)).toMatchObject({ ok: true });
			expect(await removeClassType(created.id)).toMatchObject({ ok: true });
			expect((await prisma.classType.findUniqueOrThrow({ where: { id: created.id } })).archivedAt).not.toBeNull();
			expect(await prisma.classSession.findUnique({ where: { id: session.id } })).not.toBeNull();
		});

		it("an archived class type leaves the lists but its sessions stay", async () => {
			const type = await puppy(mine);
			await prisma.weeklySlot.updateMany({ where: { classTypeId: type.id }, data: { archivedAt: new Date() } });
			await removeClassType(type.id);
			expect((await classTypesOf(mine)).map((c) => c.slug)).not.toContain("puppy-flow");
			expect(await prisma.classSession.count({ where: { classTypeId: type.id, startsAt: { gt: NOW } } })).toBeGreaterThan(0);
		});

		it("cannot be removed twice", async () => {
			await createClassType(undefined, typeForm());
			const created = await prisma.classType.findFirstOrThrow({
				where: { demoSessionId: mine.demoSessionId, name: "Sunrise Stretch" },
			});
			expect((await removeClassType(created.id)).ok).toBe(true);
			expect(await removeClassType(created.id)).toMatchObject({ ok: false, code: "NOT_FOUND" });
		});
	});

	it("never changes the studio of another demo whatever the admin does", async () => {
		const snapshot = async () => ({
			types: await prisma.classType.findMany({ where: { demoSessionId: other.demoSessionId }, orderBy: { id: "asc" } }),
			sessions: await prisma.classSession.findMany({ where: { demoSessionId: other.demoSessionId }, orderBy: { id: "asc" } }),
		});
		const before = await snapshot();
		const type = await puppy(mine);
		await createClassType(undefined, typeForm());
		await updateClassType(type.id, undefined, typeForm({ name: "Mine only", capacity: "30", durationMinutes: "60" }));
		expect(await snapshot()).toEqual(before);
	});
});
