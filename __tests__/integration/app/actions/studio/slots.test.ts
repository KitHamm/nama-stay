import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { auth, revalidatePath } = vi.hoisted(() => ({ auth: vi.fn(), revalidatePath: vi.fn() }));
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
vi.mock("@kithamm/logger", () => ({ createLogger: () => ({ info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() }) }));

const { prisma } = await import("@/lib/prisma");
const { createSlot, updateSlot, removeSlot } = await import("@/app/actions/studio/slots");
const { bookSession } = await import("@/app/actions/bookings");
const { updateClassType } = await import("@/app/actions/studio/class-types");
const { resetDatabase } = await import("../../../../utils/db");
const { NOW, makeStudio, sessionFor, formData, bookDogs } = await import("../../../../utils/studio");
type Studio = Awaited<ReturnType<typeof makeStudio>>;

type Fields = { weekday: string; startTime: string; classTypeId: string; instructorId: string };
const slotForm = (v: Fields) => formData(v);

const liveSlots = (s: Studio) => prisma.weeklySlot.findMany({ where: { demoSessionId: s.demoSessionId, archivedAt: null } });
const typeBySlug = (s: Studio, slug: string) =>
	prisma.classType.findUniqueOrThrow({ where: { demoSessionId_slug: { demoSessionId: s.demoSessionId, slug } } });
const slotBySlug = (s: Studio, slug: string) =>
	prisma.weeklySlot.findUniqueOrThrow({ where: { demoSessionId_slug: { demoSessionId: s.demoSessionId, slug } } });
const sessionsOf = (slotId: string) => prisma.classSession.findMany({ where: { weeklySlotId: slotId }, orderBy: { startsAt: "asc" } });
const instructors = (s: Studio) => prisma.instructor.findMany({ where: { demoSessionId: s.demoSessionId }, orderBy: { position: "asc" } });

describe("slot actions against the database", () => {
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

	/** A valid slot on a day and time nobody teaches, for the first class and instructor. */
	async function fields(over: Partial<Fields> = {}): Promise<Fields> {
		const [ada] = await instructors(mine);
		const type = await typeBySlug(mine, "puppy-flow");
		return { weekday: "SATURDAY", startTime: "07:15", classTypeId: type.id, instructorId: ada.id, ...over };
	}

	describe("access, before any database work", () => {
		const callers: [string, () => Promise<unknown>][] = [
			["createSlot", async () => createSlot(undefined, slotForm(await fields()))],
			["updateSlot", async () => updateSlot("some-id", undefined, slotForm(await fields()))],
			["removeSlot", () => removeSlot("some-id")],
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
					const before = await prisma.classSession.count();
					expect(await call()).toMatchObject({ ok: false, code });
					expect(transaction).not.toHaveBeenCalled();
					expect(await prisma.classSession.count()).toBe(before);
					expect(revalidatePath).not.toHaveBeenCalled();
					transaction.mockRestore();
				});
			}
		}
	});

	describe("createSlot", () => {
		it("saves nothing for invalid input", async () => {
			const before = (await liveSlots(mine)).length;
			const result = await createSlot(undefined, slotForm({ ...(await fields()), startTime: "22:00", weekday: "FUNDAY" }));
			expect(result).toMatchObject({ ok: false, code: "VALIDATION" });
			expect(result).toHaveProperty("fields.weekday");
			expect(result).toHaveProperty("fields.startTime");
			expect(await liveSlots(mine)).toHaveLength(before);
		});

		it("creates the slot and its sessions from now to the end of the 28-day window, with the class's capacity and duration", async () => {
			const f = await fields();
			const result = await createSlot(undefined, slotForm(f));
			expect(result).toMatchObject({ ok: true, message: "Added to the schedule. 4 sessions created." });
			const slot = await prisma.weeklySlot.findFirstOrThrow({ where: { demoSessionId: mine.demoSessionId, startTime: "07:15" } });
			expect(slot).toMatchObject({ weekday: "SATURDAY", classTypeId: f.classTypeId, instructorId: f.instructorId, archivedAt: null });
			const type = await typeBySlug(mine, "puppy-flow");
			const sessions = await sessionsOf(slot.id);
			// Saturday 07:15 London (BST): 6, 13, 20 and 27 June.
			expect(sessions.map((s) => s.startsAt.toISOString())).toEqual([
				"2026-06-06T06:15:00.000Z",
				"2026-06-13T06:15:00.000Z",
				"2026-06-20T06:15:00.000Z",
				"2026-06-27T06:15:00.000Z",
			]);
			for (const s of sessions) {
				expect(s).toMatchObject({
					capacity: type.capacity,
					classTypeId: f.classTypeId,
					instructorId: f.instructorId,
					demoSessionId: mine.demoSessionId,
				});
				expect(s.endsAt.getTime() - s.startsAt.getTime()).toBe(type.durationMinutes * 60_000);
			}
			expect(revalidatePath).toHaveBeenCalledWith("/timetable");
		});

		it("makes no session before now and picks day 28 when today's has already started", async () => {
			const f = await fields({ weekday: "WEDNESDAY", startTime: "09:00" }); // today, 09:00 London is before 13:00
			await createSlot(undefined, slotForm(f));
			const slot = await prisma.weeklySlot.findFirstOrThrow({
				where: { demoSessionId: mine.demoSessionId, startTime: "09:00", weekday: "WEDNESDAY" },
			});
			const sessions = await sessionsOf(slot.id);
			expect(sessions.every((s) => s.startsAt > NOW)).toBe(true);
			expect(sessions.map((s) => s.startsAt.toISOString())).toEqual([
				"2026-06-10T08:00:00.000Z",
				"2026-06-17T08:00:00.000Z",
				"2026-06-24T08:00:00.000Z",
				"2026-07-01T08:00:00.000Z",
			]);
		});

		it("includes a session later today", async () => {
			await createSlot(undefined, slotForm(await fields({ weekday: "WEDNESDAY", startTime: "18:05" })));
			const slot = await prisma.weeklySlot.findFirstOrThrow({ where: { demoSessionId: mine.demoSessionId, startTime: "18:05" } });
			expect((await sessionsOf(slot.id))[0].startsAt.toISOString()).toBe("2026-06-03T17:05:00.000Z");
		});

		it("uses the demo's own window, so a demo created earlier gets fewer sessions", async () => {
			await prisma.demoSession.update({ where: { id: mine.demoSessionId }, data: { createdAt: new Date("2026-05-20T12:00:00Z") } });
			const result = await createSlot(undefined, slotForm(await fields()));
			expect(result).toMatchObject({ ok: true, message: "Added to the schedule. 2 sessions created." });
			const slot = await prisma.weeklySlot.findFirstOrThrow({ where: { demoSessionId: mine.demoSessionId, startTime: "07:15" } });
			expect((await sessionsOf(slot.id)).map((s) => s.startsAt.toISOString())).toEqual([
				"2026-06-06T06:15:00.000Z",
				"2026-06-13T06:15:00.000Z",
			]);
		});

		it("says 1 session for one", async () => {
			await prisma.demoSession.update({ where: { id: mine.demoSessionId }, data: { createdAt: new Date("2026-05-14T12:00:00Z") } });
			const result = await createSlot(undefined, slotForm(await fields()));
			expect(result).toMatchObject({ ok: true, message: "Added to the schedule. 1 session created." });
		});

		it("gives each slot a unique slug in the demo", async () => {
			await createSlot(undefined, slotForm(await fields({ startTime: "07:15" })));
			const [, grace] = await instructors(mine);
			await createSlot(undefined, slotForm(await fields({ startTime: "07:15", instructorId: grace.id })));
			const slugs = (
				await prisma.weeklySlot.findMany({ where: { demoSessionId: mine.demoSessionId, weekday: "SATURDAY", startTime: "07:15" } })
			).map((s) => s.slug);
			expect(new Set(slugs).size).toBe(2);
		});

		it("refuses a class or instructor from another demo, a made-up one and an archived class, on their own fields", async () => {
			const f = await fields();
			const theirType = await typeBySlug(other, "doga");
			const [theirInstructor] = await instructors(other);
			const before = (await liveSlots(mine)).length;
			expect(await createSlot(undefined, slotForm({ ...f, classTypeId: theirType.id }))).toHaveProperty("fields.classTypeId");
			expect(await createSlot(undefined, slotForm({ ...f, classTypeId: "made-up" }))).toHaveProperty("fields.classTypeId");
			expect(await createSlot(undefined, slotForm({ ...f, instructorId: theirInstructor.id }))).toHaveProperty("fields.instructorId");
			expect(await createSlot(undefined, slotForm({ ...f, instructorId: "made-up" }))).toHaveProperty("fields.instructorId");
			await prisma.classType.update({ where: { id: f.classTypeId }, data: { archivedAt: new Date() } });
			expect(await createSlot(undefined, slotForm(f))).toHaveProperty("fields.classTypeId");
			expect(await liveSlots(mine)).toHaveLength(before);
			expect(await liveSlots(other)).toHaveLength(15);
		});

		it("refuses a class that would end after midnight", async () => {
			const f = await fields({ startTime: "21:00" });
			await prisma.classType.update({ where: { id: f.classTypeId }, data: { durationMinutes: 180 } });
			const result = await createSlot(undefined, slotForm(f));
			expect(result).toMatchObject({ ok: false, code: "CONFLICT" });
			expect(result).toHaveProperty("fields.startTime");
			await prisma.classType.update({ where: { id: f.classTypeId }, data: { durationMinutes: 175 } });
			expect((await createSlot(undefined, slotForm(f))).ok).toBe(true);
		});

		it("refuses an instructor's second live slot at the same day and time, naming the clash, but not another instructor's or an archived one's", async () => {
			const existing = (await liveSlots(mine))[0];
			const instructor = await prisma.instructor.findUniqueOrThrow({ where: { id: existing.instructorId } });
			const same = {
				weekday: existing.weekday,
				startTime: existing.startTime,
				classTypeId: existing.classTypeId,
				instructorId: existing.instructorId,
			};
			const result = await createSlot(undefined, slotForm(same));
			expect(result).toMatchObject({ ok: false, code: "CONFLICT" });
			expect((result as unknown as { fields: { startTime: string } }).fields.startTime).toContain(instructor.name);
			expect(await liveSlots(mine)).toHaveLength(15);
			const spare = (await instructors(mine)).find((i) => i.id !== existing.instructorId)!;
			const clashFree = (await liveSlots(mine)).every(
				(s) => !(s.instructorId === spare.id && s.weekday === existing.weekday && s.startTime === existing.startTime),
			);
			expect(clashFree).toBe(true);
			expect((await createSlot(undefined, slotForm({ ...same, instructorId: spare.id }))).ok).toBe(true);
			await prisma.weeklySlot.update({ where: { id: existing.id }, data: { archivedAt: new Date() } });
			expect((await createSlot(undefined, slotForm(same))).ok).toBe(true);
		});

		it("refuses a new slot once the demo holds 200 rows in total, archived included, and says removing won't help", async () => {
			const f = await fields();
			const [ada] = await instructors(mine);
			const existing = await prisma.weeklySlot.count({ where: { demoSessionId: mine.demoSessionId } });
			await prisma.weeklySlot.createMany({
				data: Array.from({ length: 200 - existing }, (_, i) => ({
					demoSessionId: mine.demoSessionId,
					slug: `old-${i}`,
					classTypeId: f.classTypeId,
					instructorId: ada.id,
					weekday: "SUNDAY" as const,
					startTime: "06:00",
					archivedAt: new Date(),
				})),
			});
			const refused = await createSlot(undefined, slotForm(f));
			expect(refused).toMatchObject({ ok: false, code: "CONFLICT", message: expect.stringContaining("limit") });
			expect(refused).toMatchObject({ message: expect.not.stringContaining("Remove one") });
			expect(await prisma.weeklySlot.count({ where: { demoSessionId: mine.demoSessionId } })).toBe(200);
		});

		it("refuses the 41st live slot, counting archived ones as free", async () => {
			const f = await fields();
			const [ada] = await instructors(mine);
			const existing = await liveSlots(mine);
			const rows = Array.from({ length: 40 - existing.length }, (_, i) => ({
				demoSessionId: mine.demoSessionId,
				slug: `filler-${i}`,
				classTypeId: f.classTypeId,
				instructorId: ada.id,
				weekday: "SUNDAY" as const,
				startTime: `${String(6 + Math.floor(i / 12)).padStart(2, "0")}:${String((i % 12) * 5).padStart(2, "0")}`,
			}));
			await prisma.weeklySlot.createMany({ data: rows });
			expect(await liveSlots(mine)).toHaveLength(40);
			const refused = await createSlot(undefined, slotForm(f));
			expect(refused).toMatchObject({ ok: false, code: "CONFLICT", message: expect.stringContaining("40") });
			expect(await liveSlots(mine)).toHaveLength(40);
			await prisma.weeklySlot.update({
				where: { demoSessionId_slug: { demoSessionId: mine.demoSessionId, slug: "filler-0" } },
				data: { archivedAt: new Date() },
			});
			expect((await createSlot(undefined, slotForm(f))).ok).toBe(true);
		});

		it("lets only one of several concurrent identical adds through", async () => {
			const f = await fields();
			const results = await Promise.all(Array.from({ length: 4 }, () => createSlot(undefined, slotForm(f))));
			expect(results.filter((r) => r.ok)).toHaveLength(1);
			expect(await prisma.weeklySlot.count({ where: { demoSessionId: mine.demoSessionId, startTime: "07:15" } })).toBe(1);
		});

		it("cannot pass the cap with concurrent adds", async () => {
			const f = await fields();
			const [ada] = await instructors(mine);
			const existing = await liveSlots(mine);
			await prisma.weeklySlot.createMany({
				data: Array.from({ length: 39 - existing.length }, (_, i) => ({
					demoSessionId: mine.demoSessionId,
					slug: `filler-${i}`,
					classTypeId: f.classTypeId,
					instructorId: ada.id,
					weekday: "SUNDAY" as const,
					startTime: `${String(6 + Math.floor(i / 12)).padStart(2, "0")}:${String((i % 12) * 5).padStart(2, "0")}`,
				})),
			});
			const results = await Promise.all(
				["08:05", "08:10", "08:15", "08:20"].map((startTime) => createSlot(undefined, slotForm({ ...f, startTime }))),
			);
			expect(results.filter((r) => r.ok)).toHaveLength(1);
			expect(await liveSlots(mine)).toHaveLength(40);
		});
	});

	describe("updateSlot", () => {
		/** A fresh Saturday slot with four unbooked sessions, so no fill-plan bookings interfere. */
		async function freshSlot() {
			const f = await fields();
			await createSlot(undefined, slotForm(f));
			const slot = await prisma.weeklySlot.findFirstOrThrow({ where: { demoSessionId: mine.demoSessionId, startTime: "07:15" } });
			return { f, slot };
		}

		it("returns NOT_FOUND for a made-up id, another demo's slot and an archived slot, changing nothing", async () => {
			const f = await fields({ startTime: "07:45" });
			const theirs = (await liveSlots(other))[0];
			const before = await prisma.weeklySlot.findUniqueOrThrow({ where: { id: theirs.id } });
			for (const id of ["made-up", theirs.id]) {
				expect(await updateSlot(id, undefined, slotForm(f))).toMatchObject({ ok: false, code: "NOT_FOUND" });
			}
			expect(await prisma.weeklySlot.findUniqueOrThrow({ where: { id: theirs.id } })).toEqual(before);
			const mineSlot = (await liveSlots(mine))[0];
			await prisma.weeklySlot.update({ where: { id: mineSlot.id }, data: { archivedAt: new Date() } });
			expect(await updateSlot(mineSlot.id, undefined, slotForm(f))).toMatchObject({ ok: false, code: "NOT_FOUND" });
		});

		it("saves nothing for invalid input", async () => {
			const { f, slot } = await freshSlot();
			const result = await updateSlot(slot.id, undefined, slotForm({ ...f, startTime: "5pm" }));
			expect(result).toMatchObject({ ok: false, code: "VALIDATION" });
			expect((await prisma.weeklySlot.findUniqueOrThrow({ where: { id: slot.id } })).startTime).toBe("07:15");
		});

		it("moves the unbooked upcoming sessions to the new day and time", async () => {
			const { f, slot } = await freshSlot();
			const result = await updateSlot(slot.id, undefined, slotForm({ ...f, weekday: "THURSDAY", startTime: "10:30" }));
			expect(result).toMatchObject({ ok: true, message: "Saved. 4 upcoming sessions updated." });
			const row = await prisma.weeklySlot.findUniqueOrThrow({ where: { id: slot.id } });
			expect(row).toMatchObject({ weekday: "THURSDAY", startTime: "10:30" });
			expect((await sessionsOf(slot.id)).map((s) => s.startsAt.toISOString())).toEqual([
				"2026-06-04T09:30:00.000Z",
				"2026-06-11T09:30:00.000Z",
				"2026-06-18T09:30:00.000Z",
				"2026-06-25T09:30:00.000Z",
			]);
		});

		it("keeps a booked session's details and link, and says so in the flash", async () => {
			const { f, slot } = await freshSlot();
			const [first, second] = await sessionsOf(slot.id);
			await bookDogs(mine, second.id, 2);
			const result = await updateSlot(slot.id, undefined, slotForm({ ...f, weekday: "THURSDAY", startTime: "10:30" }));
			expect(result).toMatchObject({ ok: true, message: "Saved. 4 upcoming sessions updated. 1 booked session kept its old time." });
			const kept = await prisma.classSession.findUniqueOrThrow({ where: { id: second.id } });
			expect(kept).toEqual(second);
			expect(kept.weeklySlotId).toBe(slot.id);
			expect(await prisma.bookingDog.count({ where: { classSessionId: second.id } })).toBe(2);
			expect(await prisma.classSession.findUnique({ where: { id: first.id } })).toBeNull();
			expect(await prisma.classSession.count({ where: { weeklySlotId: slot.id } })).toBe(5);
		});

		it("skips an occurrence that collides with a kept booked session of the same slot", async () => {
			const { f, slot } = await freshSlot();
			const [first] = await sessionsOf(slot.id);
			await bookDogs(mine, first.id, 1);
			const [, , c3] = await instructors(mine);
			// Same day and time, another class and instructor: the regenerated 6 June would sit on the kept booked one.
			const dogaType = await typeBySlug(mine, "doga");
			const result = await updateSlot(slot.id, undefined, slotForm({ ...f, classTypeId: dogaType.id, instructorId: c3.id }));
			expect(result).toMatchObject({ ok: true, message: "Saved. 3 upcoming sessions updated. 1 booked session kept its old time." });
			const sessions = await sessionsOf(slot.id);
			expect(sessions).toHaveLength(4);
			expect(new Set(sessions.map((s) => s.startsAt.getTime())).size).toBe(4);
			expect(sessions[0].id).toBe(first.id);
			expect(sessions[0].classTypeId).toBe(f.classTypeId);
			expect(sessions.slice(1).every((s) => s.classTypeId === dogaType.id && s.instructorId === c3.id)).toBe(true);
		});

		it("regenerates unbooked sessions with the new class's capacity and duration and instructor", async () => {
			const { f, slot } = await freshSlot();
			const dogaType = await typeBySlug(mine, "doga");
			const [, grace] = await instructors(mine);
			await updateSlot(slot.id, undefined, slotForm({ ...f, classTypeId: dogaType.id, instructorId: grace.id }));
			for (const s of await sessionsOf(slot.id)) {
				expect(s).toMatchObject({ classTypeId: dogaType.id, instructorId: grace.id, capacity: dogaType.capacity });
				expect(s.endsAt.getTime() - s.startsAt.getTime()).toBe(dogaType.durationMinutes * 60_000);
			}
		});

		it("never changes past sessions of the slot", async () => {
			const slot = await slotBySlug(mine, "mon-puppy");
			const pastBefore = (await sessionsOf(slot.id)).filter((s) => s.startsAt <= NOW);
			expect(pastBefore.length).toBeGreaterThan(0);
			const f = await fields({ weekday: "TUESDAY", startTime: "07:10" });
			expect((await updateSlot(slot.id, undefined, slotForm(f))).ok).toBe(true);
			const after = await sessionsOf(slot.id);
			for (const s of pastBefore) expect(after.find((a) => a.id === s.id)).toEqual(s);
		});

		it("accepts saving a slot unchanged (it doesn't clash with itself)", async () => {
			const { f, slot } = await freshSlot();
			expect((await updateSlot(slot.id, undefined, slotForm(f))).ok).toBe(true);
		});

		it("refuses a change that clashes with the instructor's other live slot and changes nothing", async () => {
			const { f, slot } = await freshSlot();
			const other1 = (await liveSlots(mine)).find((s) => s.id !== slot.id)!;
			const before = await sessionsOf(slot.id);
			const result = await updateSlot(
				slot.id,
				undefined,
				slotForm({ ...f, instructorId: other1.instructorId, weekday: other1.weekday, startTime: other1.startTime }),
			);
			expect(result).toMatchObject({ ok: false, code: "CONFLICT" });
			expect(await sessionsOf(slot.id)).toEqual(before);
			expect((await prisma.weeklySlot.findUniqueOrThrow({ where: { id: slot.id } })).startTime).toBe("07:15");
		});

		it("refuses an archived or other-demo class and instructor", async () => {
			const { f, slot } = await freshSlot();
			const theirType = await typeBySlug(other, "doga");
			expect(await updateSlot(slot.id, undefined, slotForm({ ...f, classTypeId: theirType.id }))).toHaveProperty(
				"fields.classTypeId",
			);
			const [theirInstructor] = await instructors(other);
			expect(await updateSlot(slot.id, undefined, slotForm({ ...f, instructorId: theirInstructor.id }))).toHaveProperty(
				"fields.instructorId",
			);
		});

		it("refuses a class that would end after midnight at the new time", async () => {
			const { f, slot } = await freshSlot();
			await prisma.classType.update({ where: { id: f.classTypeId }, data: { durationMinutes: 180 } });
			const result = await updateSlot(slot.id, undefined, slotForm({ ...f, startTime: "21:00" }));
			expect(result).toMatchObject({ ok: false, code: "CONFLICT" });
			expect(result).toHaveProperty("fields.startTime");
		});

		it("does not touch another demo's slots, sessions or the template", async () => {
			const before = await prisma.classSession.findMany({ where: { demoSessionId: other.demoSessionId }, orderBy: { id: "asc" } });
			const { f, slot } = await freshSlot();
			await updateSlot(slot.id, undefined, slotForm({ ...f, startTime: "07:20" }));
			expect(await prisma.classSession.findMany({ where: { demoSessionId: other.demoSessionId }, orderBy: { id: "asc" } })).toEqual(
				before,
			);
		});

		it("counts a booking committed just before the edit's locks as booked", async () => {
			const { f, slot } = await freshSlot();
			const [first] = await sessionsOf(slot.id);
			let pending: Promise<unknown> = Promise.resolve();
			await prisma.$transaction(async (tx) => {
				await tx.$queryRaw`SELECT 1 FROM "ClassSession" WHERE id = ${first.id} FOR UPDATE`;
				pending = updateSlot(slot.id, undefined, slotForm({ ...f, weekday: "THURSDAY", startTime: "10:30" }));
				await new Promise((resolve) => setTimeout(resolve, 400));
				const booking = await tx.booking.create({ data: { demoSessionId: mine.demoSessionId, classSessionId: first.id } });
				const dog = await tx.dog.create({
					data: { demoSessionId: mine.demoSessionId, ownerName: "Late", name: "Late", breed: "Mutt", ageYears: 1, avatar: 1 },
				});
				await tx.bookingDog.create({
					data: { demoSessionId: mine.demoSessionId, bookingId: booking.id, classSessionId: first.id, dogId: dog.id },
				});
			});
			expect(await pending).toMatchObject({ ok: true, message: expect.stringContaining("1 booked session kept") });
			expect(await prisma.classSession.findUnique({ where: { id: first.id } })).toEqual(first);
		});

		it("applies a class edit and a slot edit in turn without losing booked sessions", async () => {
			const { f, slot } = await freshSlot();
			const [first] = await sessionsOf(slot.id);
			await bookDogs(mine, first.id, 3);
			const type = await typeBySlug(mine, "puppy-flow");
			const edit = await updateClassType(
				type.id,
				undefined,
				formData({ name: type.name, blurb: type.blurb, durationMinutes: String(type.durationMinutes), capacity: "20" }),
			);
			expect(edit.ok).toBe(true);
			expect((await updateSlot(slot.id, undefined, slotForm({ ...f, startTime: "07:30" }))).ok).toBe(true);
			expect(await prisma.bookingDog.count({ where: { classSessionId: first.id } })).toBe(3);
			expect((await prisma.classSession.findUniqueOrThrow({ where: { id: first.id } })).capacity).toBe(20);
		});
	});

	describe("removeSlot", () => {
		async function freshSlot() {
			await createSlot(undefined, slotForm(await fields()));
			return prisma.weeklySlot.findFirstOrThrow({ where: { demoSessionId: mine.demoSessionId, startTime: "07:15" } });
		}

		it("returns NOT_FOUND for a made-up id, another demo's slot and an already archived one", async () => {
			const theirs = (await liveSlots(other))[0];
			for (const id of ["made-up", theirs.id]) expect(await removeSlot(id)).toMatchObject({ ok: false, code: "NOT_FOUND" });
			expect(await prisma.weeklySlot.findUnique({ where: { id: theirs.id } })).not.toBeNull();
			expect(await prisma.classSession.count({ where: { weeklySlotId: theirs.id } })).toBeGreaterThan(0);
		});

		it("deletes a slot with only unbooked upcoming sessions, and its sessions", async () => {
			const slot = await freshSlot();
			const result = await removeSlot(slot.id);
			expect(result).toMatchObject({ ok: true, message: "Session removed from the schedule." });
			expect(await prisma.weeklySlot.findUnique({ where: { id: slot.id } })).toBeNull();
			expect(await prisma.classSession.count({ where: { weeklySlotId: slot.id } })).toBe(0);
		});

		it("archives the slot when a booked session remains, keeping that session and its bookings, and says how many", async () => {
			const slot = await freshSlot();
			const [first, second] = await sessionsOf(slot.id);
			await bookDogs(mine, second.id, 2);
			const result = await removeSlot(slot.id);
			expect(result).toMatchObject({ ok: true, message: expect.stringMatching(/1 booked session kept/) });
			expect((await prisma.weeklySlot.findUniqueOrThrow({ where: { id: slot.id } })).archivedAt).not.toBeNull();
			expect(await prisma.classSession.findUnique({ where: { id: second.id } })).not.toBeNull();
			expect(await prisma.classSession.findUnique({ where: { id: first.id } })).toBeNull();
			expect(await prisma.bookingDog.count({ where: { classSessionId: second.id } })).toBe(2);
			expect(await prisma.classSession.count({ where: { weeklySlotId: slot.id } })).toBe(1);
		});

		it("archives a template slot, whose past-week session remains, deleting only its unbooked upcoming sessions", async () => {
			const slot = await slotBySlug(mine, "mon-puppy");
			const before = await sessionsOf(slot.id);
			const past = before.filter((s) => s.startsAt <= NOW);
			expect(past.length).toBe(1);
			const bookedUpcoming = [];
			for (const s of before.filter((x) => x.startsAt > NOW)) {
				if ((await prisma.bookingDog.count({ where: { classSessionId: s.id } })) > 0) bookedUpcoming.push(s);
			}
			expect(await removeSlot(slot.id)).toMatchObject({ ok: true });
			const row = await prisma.weeklySlot.findUniqueOrThrow({ where: { id: slot.id } });
			expect(row.archivedAt).not.toBeNull();
			const after = await sessionsOf(slot.id);
			expect(after.map((s) => s.id).sort()).toEqual([...past, ...bookedUpcoming].map((s) => s.id).sort());
			expect((await liveSlots(mine)).map((s) => s.id)).not.toContain(slot.id);
		});

		it("ends a booking attempted while the removal holds the lock as 'no longer on the timetable', and keeps nothing of it", async () => {
			const slot = await freshSlot();
			const [first] = await sessionsOf(slot.id);
			const dog = await prisma.dog.findFirstOrThrow({ where: { ownerUserId: mine.ownerId } });
			let removal: Promise<unknown> = Promise.resolve();
			let booking: Promise<unknown> = Promise.resolve();
			await prisma.$transaction(async (tx) => {
				await tx.$queryRaw`SELECT 1 FROM "ClassSession" WHERE id = ${first.id} FOR UPDATE`;
				removal = removeSlot(slot.id);
				await new Promise((resolve) => setTimeout(resolve, 300));
				auth.mockResolvedValue(sessionFor(mine, "OWNER"));
				booking = bookSession(first.id, undefined, formData({ dog: dog.id }));
				await new Promise((resolve) => setTimeout(resolve, 300));
			});
			expect(await removal).toMatchObject({ ok: true });
			expect(await booking).toMatchObject({ ok: false, code: "NOT_FOUND", message: "This session is no longer on the timetable." });
			expect(await prisma.booking.count({ where: { classSessionId: first.id } })).toBe(0);
			expect(await prisma.classSession.findUnique({ where: { id: first.id } })).toBeNull();
		});

		it("cannot remove the same slot twice", async () => {
			const slot = await freshSlot();
			expect((await removeSlot(slot.id)).ok).toBe(true);
			expect(await removeSlot(slot.id)).toMatchObject({ ok: false, code: "NOT_FOUND" });
		});

		it("does not touch another demo", async () => {
			const before = await prisma.classSession.count({ where: { demoSessionId: other.demoSessionId } });
			await removeSlot((await freshSlot()).id);
			expect(await prisma.classSession.count({ where: { demoSessionId: other.demoSessionId } })).toBe(before);
			expect(await liveSlots(other)).toHaveLength(15);
		});
	});
});
