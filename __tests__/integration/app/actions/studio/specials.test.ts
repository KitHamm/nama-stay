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
const { createSpecial, updateSpecial, updateSpecialText, removeSpecial } = await import("@/app/actions/studio/specials");
const { removeClassType, updateClassType } = await import("@/app/actions/studio/class-types");
const { createSlot, removeSlot } = await import("@/app/actions/studio/slots");
const { cancelSession } = await import("@/app/actions/studio/sessions");
const { lockSessions } = await import("@/lib/bookings/session-locks");
const { findAdminSession, getSpecialDateRange, listAdminSpecials, listAdminWeekSessions } = await import("@/lib/dal/admin");
const { resetDatabase } = await import("../../../../utils/db");
const { NOW, HOUR, makeStudio, sessionFor, formData, bookDogs, classTypeValues } = await import("../../../../utils/studio");
const { classTypeBySlug, freeInstructor, makeSpecial, seededSpecial, specialsOf } = await import("../../../../utils/specials");
type Studio = Awaited<ReturnType<typeof makeStudio>>;

const GONE = { ok: false, code: "NOT_FOUND", message: "This special session is no longer on the timetable." };
const CAP = {
	ok: false,
	code: "CONFLICT",
	message: "You can have up to 6 upcoming special sessions. Remove or cancel one to add another.",
};
const BOOKED = {
	ok: false,
	code: "CONFLICT",
	message: "A dog is booked, held or waiting in this session, so only its title and note can change. Nothing was saved.",
};
const BOOKED_REMOVE = {
	ok: false,
	code: "CONFLICT",
	message: "A dog is booked, held or waiting in this session, so it can't be removed. Cancel the session instead.",
};
const STARTED = { ok: false, code: "CONFLICT", message: "This special session has already started, so it can't be changed." };
const CANCELLED = { ok: false, code: "CONFLICT", message: "This special session was cancelled, so it can't be changed." };
const CLASS_HAS_SPECIAL = "This class has an upcoming special session. Change, remove or cancel it first.";

type Values = Record<string, string>;
type Result = { ok: boolean; message?: string; code?: string; fields?: Record<string, string> };

describe("special session actions against the database", () => {
	let mine: Studio;
	let other: Studio;
	let free: { id: string };
	let doga: { id: string; name: string; durationMinutes: number; capacity: number };

	beforeEach(async () => {
		vi.clearAllMocks();
		await resetDatabase();
		vi.useFakeTimers({ toFake: ["Date"] });
		vi.setSystemTime(NOW);
		mine = await makeStudio("ip-1");
		other = await makeStudio("ip-2");
		free = await freeInstructor(mine);
		doga = await classTypeBySlug(mine, "doga");
		auth.mockResolvedValue(sessionFor(mine, "ADMIN"));
	});
	afterEach(() => vi.useRealTimers());

	/** A valid form: Friday 5 June, 10:00 London, with an instructor who has nothing on. */
	const values = (over: Values = {}): Values => ({
		title: "Solstice Stretch",
		note: "Bring a lantern.",
		classTypeId: doga.id,
		instructorId: free.id,
		date: "2026-06-05",
		startTime: "10:00",
		durationMinutes: "60",
		capacity: "6",
		...over,
	});
	const add = (over: Values = {}) => createSpecial(undefined, formData(values(over))) as Promise<Result>;
	const added = async (over: Values = {}) => {
		expect(await add(over)).toMatchObject({ ok: true });
		return prisma.classSession.findFirstOrThrow({
			where: { demoSessionId: mine.demoSessionId, title: over.title ?? "Solstice Stretch" },
		});
	};
	const edit = (id: string, over: Values = {}) => updateSpecial(id, undefined, formData(values(over))) as Promise<Result>;
	const editText = (id: string, over: Values) => updateSpecialText(id, undefined, formData(over)) as Promise<Result>;
	const row = (id: string) => prisma.classSession.findUniqueOrThrow({ where: { id } });
	const count = () => prisma.classSession.count({ where: { demoSessionId: mine.demoSessionId } });

	describe("access, before any database work", () => {
		const callers: [string, () => Promise<unknown>][] = [
			["createSpecial", () => createSpecial(undefined, formData(values()))],
			["updateSpecial", () => updateSpecial("some-id", undefined, formData(values()))],
			["updateSpecialText", () => updateSpecialText("some-id", undefined, formData(values()))],
			["removeSpecial", () => removeSpecial("some-id")],
		];
		const situations: [string, () => void, string][] = [
			["a signed-out visitor", () => auth.mockResolvedValue(null), "NOT_AUTHORIZED"],
			["an owner", () => auth.mockResolvedValue(sessionFor(mine, "OWNER")), "FORBIDDEN"],
			["an expired demo", () => auth.mockResolvedValue({ demoExpired: true }), "EXPIRED"],
		];
		for (const [action, call] of callers) {
			for (const [who, setUp, code] of situations) {
				it(`${action} refuses ${who} with ${code} and touches nothing`, async () => {
					setUp();
					const transaction = vi.spyOn(prisma, "$transaction");
					const before = await count();
					expect(await call()).toMatchObject({ ok: false, code });
					expect(transaction).not.toHaveBeenCalled();
					expect(await count()).toBe(before);
					expect(revalidatePath).not.toHaveBeenCalled();
					transaction.mockRestore();
				});
			}
		}
	});

	describe("another demo, and ids that aren't a special", () => {
		it("refuses another demo's special from update, text update and remove, and leaves it alone", async () => {
			const theirs = await seededSpecial(other);
			await prisma.booking.deleteMany({ where: { classSessionId: theirs.id } });
			expect(await edit(theirs.id)).toMatchObject(GONE);
			expect(await editText(theirs.id, { title: "Mine now" })).toMatchObject(GONE);
			expect(await removeSpecial(theirs.id)).toMatchObject(GONE);
			expect(await row(theirs.id)).toEqual(theirs);
		});

		it("refuses a weekly session's id, a made-up id and a malformed one", async () => {
			const weekly = await prisma.classSession.findFirstOrThrow({
				where: { demoSessionId: mine.demoSessionId, weeklySlotId: { not: null }, startsAt: { gt: NOW } },
			});
			await prisma.booking.deleteMany({ where: { classSessionId: weekly.id } });
			for (const id of [weekly.id, "made-up", "x".repeat(200)]) {
				expect(await edit(id)).toMatchObject(GONE);
				expect(await editText(id, { title: "Renamed" })).toMatchObject(GONE);
				expect(await removeSpecial(id)).toMatchObject(GONE);
			}
			expect(await row(weekly.id)).toEqual(weekly);
		});

		it("treats another demo's class type or instructor as missing, on add and on edit", async () => {
			const theirType = await classTypeBySlug(other, "doga");
			const theirInstructor = await prisma.instructor.findFirstOrThrow({ where: { demoSessionId: other.demoSessionId } });
			const special = await added();
			const before = await count();
			for (const attempt of [
				(over: Values) => add({ title: "Another", date: "2026-06-06", ...over }),
				(over: Values) => edit(special.id, over),
			]) {
				expect((await attempt({ classTypeId: theirType.id })).fields).toHaveProperty("classTypeId");
				expect((await attempt({ instructorId: theirInstructor.id })).fields).toHaveProperty("instructorId");
				expect((await attempt({ classTypeId: "made-up" })).fields).toHaveProperty("classTypeId");
				expect((await attempt({ instructorId: "made-up" })).fields).toHaveProperty("instructorId");
			}
			expect(await count()).toBe(before);
			expect(await row(special.id)).toEqual(special);
		});

		it("refuses an archived class type", async () => {
			await prisma.classType.update({ where: { id: doga.id }, data: { archivedAt: NOW } });
			expect((await add()).fields).toHaveProperty("classTypeId");
		});

		it("doesn't count another demo's specials towards the limit or a clash", async () => {
			for (let i = 0; i < 5; i++) {
				await makeSpecial(other, { title: `Theirs ${i}`, startsAt: new Date("2026-06-05T09:00:00Z") });
			}
			expect(await add()).toMatchObject({ ok: true });
		});
	});

	describe("adding", () => {
		it("saves the special with its own length and capacity, not the class type's, and no slot", async () => {
			const result = await add({ durationMinutes: "75", capacity: "11" });
			expect(result).toMatchObject({ ok: true, message: "Special session added." });
			const special = await prisma.classSession.findFirstOrThrow({ where: { title: "Solstice Stretch" } });
			expect(special).toMatchObject({
				demoSessionId: mine.demoSessionId,
				weeklySlotId: null,
				templateSlug: null,
				note: "Bring a lantern.",
				classTypeId: doga.id,
				instructorId: free.id,
				capacity: 11,
				cancelledAt: null,
			});
			// 10:00 BST.
			expect(special.startsAt.toISOString()).toBe("2026-06-05T09:00:00.000Z");
			expect(special.endsAt.toISOString()).toBe("2026-06-05T10:15:00.000Z");
			expect(revalidatePath).toHaveBeenCalledWith("/timetable");
		});

		it.each([
			["a change", (id: string) => edit(id, { capacity: "7" })],
			["a title and note change", (id: string) => editText(id, { title: "Renamed", note: "" })],
			["a removal", (id: string) => removeSpecial(id)],
		])("refreshes the lists, the account and both session pages after %s", async (_what, change) => {
			const special = await added();
			revalidatePath.mockClear();
			expect(await change(special.id)).toMatchObject({ ok: true });
			for (const path of ["/admin/classes", "/timetable", "/account", `/admin/sessions/${special.id}`, `/book/${special.id}`]) {
				expect(revalidatePath).toHaveBeenCalledWith(path);
			}
		});

		it("accepts a 60 character title and a 300 character note, trimmed", async () => {
			const result = await add({ title: `  ${"t".repeat(60)}  `, note: "n".repeat(300) });
			expect(result).toMatchObject({ ok: true });
			const special = await prisma.classSession.findFirstOrThrow({ where: { title: "t".repeat(60) } });
			expect(special.note).toHaveLength(300);
		});

		it.each([
			["an empty title", { title: "" }, "title"],
			["a title of spaces", { title: "   " }, "title"],
			["a 61 character title", { title: "t".repeat(61) }, "title"],
			["a line break in the title", { title: "Two\nlines" }, "title"],
			["a hidden character in the title", { title: "Bad\u0007bell" }, "title"],
			["a 301 character note", { note: "n".repeat(301) }, "note"],
			["a hidden character in the note", { note: "Bad\u0007bell" }, "note"],
			["no date", { date: "" }, "date"],
			["a date that doesn't exist", { date: "2026-06-31" }, "date"],
			["a start before 06:00", { startTime: "05:55" }, "startTime"],
			["a start after 21:00", { startTime: "21:05" }, "startTime"],
			["a length under 10", { durationMinutes: "5" }, "durationMinutes"],
			["a length over 180", { durationMinutes: "185" }, "durationMinutes"],
			["a length not in steps of 5", { durationMinutes: "62" }, "durationMinutes"],
			["a capacity of 0", { capacity: "0" }, "capacity"],
			["a capacity of 31", { capacity: "31" }, "capacity"],
		])("refuses %s on its field and saves nothing", async (_name, over: Values, field) => {
			const before = await count();
			const result = await add(over);
			expect(result).toMatchObject({ ok: false, code: "VALIDATION" });
			expect(Object.keys(result.fields ?? {})).toEqual([field]);
			expect(await count()).toBe(before);
		});

		it.each([
			["06:00", "10", "1"],
			["21:00", "175", "30"],
		])("accepts the limits: start %s, %s minutes, capacity %s", async (startTime, durationMinutes, capacity) => {
			expect(await add({ startTime, durationMinutes, capacity })).toMatchObject({ ok: true });
		});

		it("refuses a session that would end after midnight (21:00 for 180 minutes ends at 24:00)", async () => {
			const result = await add({ startTime: "21:00", durationMinutes: "180" });
			expect(result).toMatchObject({ ok: false });
			expect(result.fields?.startTime).toContain("after midnight");
		});

		it("stores an empty note as null and keeps a note's line breaks", async () => {
			expect((await added({ title: "No note", note: "" })).note).toBeNull();
			expect((await added({ title: "Two lines", note: "First.\r\nSecond.", date: "2026-06-06" })).note).toBe("First.\nSecond.");
		});

		it("refuses a start in the past", async () => {
			// Now is 13:00 London on 3 June.
			const result = await add({ date: "2026-06-03", startTime: "12:55" });
			expect(result.fields).toEqual({ date: "Pick a date and time in the future." });
			expect((await add({ date: "2026-06-02" })).fields).toHaveProperty("date");
			expect(await add({ date: "2026-06-03", startTime: "13:05" })).toMatchObject({ ok: true });
		});

		it("accepts the last minute of the demo's 28 day window and refuses the one after it", async () => {
			const over = await add({ date: "2026-07-01", startTime: "13:01" });
			expect(over.fields).toEqual({ date: "Pick a start no later than Wed 1 Jul, 13:00." });
			expect(await add({ date: "2026-07-01", startTime: "13:00" })).toMatchObject({ ok: true });
		});

		it("measures the window from the demo's creation, not from now", async () => {
			await prisma.demoSession.update({ where: { id: mine.demoSessionId }, data: { createdAt: new Date("2026-05-20T12:00:00Z") } });
			expect((await add({ date: "2026-06-18" })).fields).toHaveProperty("date");
			expect(await add({ date: "2026-06-17" })).toMatchObject({ ok: true });
		});

		it("keeps London wall clock times either side of the clock change", async () => {
			const now = new Date("2026-10-15T12:00:00Z");
			vi.setSystemTime(now);
			const autumn = await makeStudio("ip-autumn", now);
			auth.mockResolvedValue(sessionFor(autumn, "ADMIN"));
			const instructor = await freeInstructor(autumn);
			const type = await classTypeBySlug(autumn, "doga");
			const over = { classTypeId: type.id, instructorId: instructor.id, startTime: "09:30" };
			expect(await add({ ...over, title: "Before", date: "2026-10-24" })).toMatchObject({ ok: true });
			expect(await add({ ...over, title: "After", date: "2026-10-26" })).toMatchObject({ ok: true });
			const specials = await prisma.classSession.findMany({
				where: { demoSessionId: autumn.demoSessionId, title: { in: ["Before", "After"] } },
				orderBy: { startsAt: "asc" },
			});
			expect(specials.map((s) => s.startsAt.toISOString())).toEqual(["2026-10-24T08:30:00.000Z", "2026-10-26T09:30:00.000Z"]);
		});

		it("refuses a repeated add by the instructor clash, leaving one row", async () => {
			expect(await add()).toMatchObject({ ok: true });
			expect((await add()).fields?.startTime).toContain("Solstice Stretch");
			expect(await prisma.classSession.count({ where: { title: "Solstice Stretch" } })).toBe(1);
		});
	});

	describe("the limit of 6 running, upcoming specials", () => {
		/** The seeded special plus `n` more. */
		const fill = async (n: number) => {
			for (let i = 0; i < n; i++) {
				await makeSpecial(mine, { title: `Filler ${i}`, startsAt: new Date(NOW.getTime() + (100 + i * 5) * HOUR) });
			}
		};

		it("adds a sixth and refuses a seventh", async () => {
			await fill(4);
			expect(await add()).toMatchObject({ ok: true });
			expect(await add({ title: "Seventh", date: "2026-06-06" })).toMatchObject(CAP);
			expect(await specialsOf(mine)).toHaveLength(6);
		});

		it("doesn't count cancelled or started specials", async () => {
			await fill(4);
			await makeSpecial(mine, { title: "Cancelled", cancelledAt: NOW, startsAt: new Date(NOW.getTime() + 200 * HOUR) });
			await makeSpecial(mine, { title: "Started", startsAt: new Date(NOW.getTime() - HOUR / 2) });
			expect(await add()).toMatchObject({ ok: true });
			expect(await add({ title: "Seventh", date: "2026-06-06" })).toMatchObject(CAP);
		});

		it("holds under parallel adds", async () => {
			await fill(4);
			const results = await Promise.all(
				["2026-06-05", "2026-06-06", "2026-06-08", "2026-06-09"].map((date) => add({ title: `On ${date}`, date })),
			);
			expect(results.filter((r) => r.ok)).toHaveLength(1);
			expect(await specialsOf(mine)).toHaveLength(6);
		});

		it("still lets one of the six be edited", async () => {
			await fill(4);
			const special = await added();
			expect(await edit(special.id, { title: "Renamed" })).toMatchObject({ ok: true });
		});
	});

	describe("the instructor clash", () => {
		/** Sessions for `free` on Friday 5 June, 10:00 to 11:00 London. */
		const existing = () => makeSpecial(mine, { title: "Already there", startsAt: new Date("2026-06-05T09:00:00Z") });

		it.each([
			["overlapping its start", "09:30"],
			["overlapping its end", "10:55"],
			["at the same time", "10:00"],
		])("refuses a special %s, naming the clash", async (_name, startTime) => {
			await existing();
			const result = await add({ startTime });
			expect(result.fields).toEqual({
				startTime: "Tess Freeman already has Already there on Fri 5 Jun, 10:00 to 11:00. Pick another time or instructor.",
			});
		});

		it("allows sessions that only touch", async () => {
			await existing();
			expect(await add({ title: "Before", startTime: "09:00" })).toMatchObject({ ok: true });
			expect(await add({ title: "After", startTime: "11:00" })).toMatchObject({ ok: true });
		});

		it("refuses an overlap with a weekly session, naming its class", async () => {
			const weekly = await prisma.classSession.findFirstOrThrow({
				where: { demoSessionId: mine.demoSessionId, weeklySlotId: { not: null }, startsAt: { gt: NOW } },
				include: { classType: true },
				orderBy: { startsAt: "asc" },
			});
			const date = weekly.startsAt.toISOString().slice(0, 10);
			const startTime = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", timeStyle: "short" }).format(weekly.startsAt);
			const result = await add({ instructorId: weekly.instructorId, date, startTime });
			expect(result.fields?.startTime).toContain(`already has ${weekly.classType.name} on`);
		});

		it("ignores cancelled sessions and another instructor's", async () => {
			const there = await existing();
			const another = await freeInstructor(mine, "Ola Other");
			expect(await add({ title: "Other instructor", instructorId: another.id })).toMatchObject({ ok: true });
			await prisma.classSession.update({ where: { id: there.id }, data: { cancelledAt: NOW } });
			expect(await add()).toMatchObject({ ok: true });
		});

		it("doesn't clash an edited special with itself, but does with another", async () => {
			await existing();
			const special = await added({ startTime: "12:00" });
			expect(await edit(special.id, { startTime: "12:30" })).toMatchObject({ ok: true });
			const result = await edit(special.id, { startTime: "10:30" });
			expect(result.fields?.startTime).toContain("Already there");
			expect((await row(special.id)).startsAt.toISOString()).toBe("2026-06-05T11:30:00.000Z");
		});

		it("doesn't check weekly slot edits against specials, and they never touch one", async () => {
			const special = await seededSpecial(mine);
			const created = await createSlot(
				undefined,
				formData({ weekday: "SUNDAY", startTime: "15:00", classTypeId: doga.id, instructorId: special.instructorId }),
			);
			expect(created).toMatchObject({ ok: true });
			const slot = await prisma.weeklySlot.findFirstOrThrow({
				where: { demoSessionId: mine.demoSessionId, weekday: "SUNDAY", startTime: "15:00" },
			});
			expect(await removeSlot(slot.id)).toMatchObject({ ok: true });
			expect(await row(special.id)).toEqual(special);
		});
	});

	describe("editing and removing an unbooked special", () => {
		it("changes every field", async () => {
			const special = await added();
			const type = await classTypeBySlug(mine, "puppy-flow");
			const another = await freeInstructor(mine, "Ola Other");
			const result = await edit(special.id, {
				title: "Midsummer",
				note: "",
				classTypeId: type.id,
				instructorId: another.id,
				date: "2026-06-08",
				startTime: "17:00",
				durationMinutes: "30",
				capacity: "3",
			});
			expect(result).toMatchObject({ ok: true, message: "Special session saved." });
			expect(await row(special.id)).toMatchObject({
				title: "Midsummer",
				note: null,
				classTypeId: type.id,
				instructorId: another.id,
				startsAt: new Date("2026-06-08T16:00:00Z"),
				endsAt: new Date("2026-06-08T16:30:00Z"),
				capacity: 3,
				weeklySlotId: null,
			});
		});

		it("repeats the date checks and writes nothing when refused", async () => {
			const special = await added();
			expect((await edit(special.id, { date: "2026-06-02" })).fields).toHaveProperty("date");
			expect((await edit(special.id, { date: "2026-07-02" })).fields).toHaveProperty("date");
			expect(await row(special.id)).toEqual(special);
		});

		it("deletes the row when removed", async () => {
			const special = await added();
			expect(await removeSpecial(special.id)).toMatchObject({ ok: true, message: "Solstice Stretch has been removed." });
			expect(await prisma.classSession.findUnique({ where: { id: special.id } })).toBeNull();
		});
	});

	describe("once a dog is booked, held or waiting", () => {
		const occupiers: [string, (id: string) => Promise<unknown>][] = [
			["booked", (id) => bookDogs(mine, id, 1)],
			["held", (id) => entry(id, new Date(NOW.getTime() + HOUR))],
			["waiting", (id) => entry(id, null)],
		];

		async function entry(classSessionId: string, holdExpiresAt: Date | null) {
			const dog = await prisma.dog.findFirstOrThrow({ where: { ownerUserId: mine.ownerId } });
			await prisma.waitlistEntry.create({
				data: {
					demoSessionId: mine.demoSessionId,
					classSessionId,
					ownerUserId: mine.ownerId,
					dogId: dog.id,
					joinedAt: NOW,
					holdExpiresAt,
				},
			});
		}

		describe.each(occupiers)("with a dog %s", (_state, occupy) => {
			it.each([
				["date", { date: "2026-06-06" }],
				["start time", { startTime: "10:05" }],
				["class", { classTypeId: "puppy" }],
				["instructor", { instructorId: "other" }],
				["length", { durationMinutes: "65" }],
				["capacity", { capacity: "7" }],
			])("refuses a changed %s and changes nothing, title included", async (_field, change: Values) => {
				const special = await added();
				await occupy(special.id);
				const over = { ...change };
				if (over.classTypeId) over.classTypeId = (await classTypeBySlug(mine, "puppy-flow")).id;
				if (over.instructorId) over.instructorId = (await freeInstructor(mine, "Ola Other")).id;
				expect(await edit(special.id, { title: "Renamed", ...over })).toMatchObject(BOOKED);
				expect(await row(special.id)).toEqual(special);
			});

			it("saves title and note, by either action, and can't be removed", async () => {
				const special = await added();
				await occupy(special.id);
				expect(await editText(special.id, { title: "Renamed", note: "New note." })).toMatchObject({ ok: true });
				expect(await row(special.id)).toMatchObject({ title: "Renamed", note: "New note.", startsAt: special.startsAt });
				expect(await edit(special.id, { title: "Again", note: "" })).toMatchObject({ ok: true });
				expect(await row(special.id)).toMatchObject({ title: "Again", note: null, capacity: 6 });
				expect(await removeSpecial(special.id)).toMatchObject(BOOKED_REMOVE);
				expect(await row(special.id)).toMatchObject({ title: "Again" });
			});
		});

		it("validates the title and note of a text-only edit", async () => {
			const special = await added();
			expect((await editText(special.id, { title: "" })).fields).toHaveProperty("title");
			expect((await editText(special.id, { title: "Ok", note: "n".repeat(301) })).fields).toHaveProperty("note");
			expect(await row(special.id)).toEqual(special);
		});
	});

	describe("started and cancelled specials", () => {
		it.each([
			["started", { startsAt: new Date(NOW.getTime()) }, STARTED],
			["cancelled", { cancelledAt: NOW }, CANCELLED],
		])("refuse everything once %s", async (_name, over, refusal) => {
			const special = await makeSpecial(mine, over);
			expect(await edit(special.id)).toMatchObject(refusal);
			expect(await editText(special.id, { title: "Renamed" })).toMatchObject(refusal);
			expect(await removeSpecial(special.id)).toMatchObject(refusal);
			expect(await row(special.id)).toEqual(special);
		});

		it("cancelling a special keeps the row and refreshes the tab", async () => {
			const special = await added();
			vi.clearAllMocks();
			auth.mockResolvedValue(sessionFor(mine, "ADMIN"));
			expect(await cancelSession(special.id)).toMatchObject({ ok: true });
			expect((await row(special.id)).cancelledAt).toEqual(NOW);
			expect(revalidatePath).toHaveBeenCalledWith("/admin/classes");
		});
	});

	describe("a refused change or removal refreshes the admin's list", () => {
		const actions: [string, (id: string) => Promise<Result>][] = [
			["updateSpecial", (id) => edit(id)],
			["updateSpecialText", (id) => editText(id, { title: "Renamed" })],
			["removeSpecial", (id) => removeSpecial(id) as Promise<Result>],
		];
		const refusals: [string, () => Promise<string>, object][] = [
			["gone", async () => "made-up", GONE],
			["started", async () => (await makeSpecial(mine, { startsAt: new Date(NOW.getTime()) })).id, STARTED],
			["cancelled", async () => (await makeSpecial(mine, { cancelledAt: NOW })).id, CANCELLED],
		];

		describe.each(actions)("%s", (_action, call) => {
			it.each(refusals)("when refused as %s", async (_reason, arrange, refusal) => {
				const id = await arrange();
				expect(await call(id)).toMatchObject(refusal);
				expect(revalidatePath).toHaveBeenCalledWith("/admin/classes");
			});
		});

		it("when a change is refused because a dog is booked", async () => {
			const special = await added();
			await bookDogs(mine, special.id, 1);
			revalidatePath.mockClear();
			expect(await edit(special.id, { capacity: "7" })).toMatchObject(BOOKED);
			expect(revalidatePath).toHaveBeenCalledWith("/admin/classes");
		});

		it("when a removal is refused because a dog is booked", async () => {
			const special = await added();
			await bookDogs(mine, special.id, 1);
			revalidatePath.mockClear();
			expect(await removeSpecial(special.id)).toMatchObject(BOOKED_REMOVE);
			expect(revalidatePath).toHaveBeenCalledWith("/admin/classes");
		});

		it("when a change is refused on a field, such as an instructor clash", async () => {
			const special = await added();
			await makeSpecial(mine, { title: "Already there", startsAt: new Date("2026-06-05T13:00:00Z") });
			const there = await prisma.classSession.findFirstOrThrow({ where: { title: "Already there" } });
			revalidatePath.mockClear();
			const result = await edit(special.id, { instructorId: there.instructorId, startTime: "14:00" });
			expect(result.ok).toBe(false);
			expect(result.fields).toBeDefined();
			expect(revalidatePath).toHaveBeenCalledWith("/admin/classes");
		});

		it("but not for invalid fields or a malformed id, where nothing was learned about the special", async () => {
			const special = await added();
			revalidatePath.mockClear();
			expect((await edit(special.id, { title: "" })).ok).toBe(false);
			expect((await editText(special.id, { title: "" })).ok).toBe(false);
			for (const [, call] of actions) expect(await call("x".repeat(200))).toMatchObject(GONE);
			expect(revalidatePath).not.toHaveBeenCalled();
		});
	});

	describe("racing a booking", () => {
		/** Starts `run` while the row lock is held, books a dog under that lock, then lets `run` go on. */
		async function afterABooking<T>(sessionId: string, run: () => Promise<T>) {
			let pending!: Promise<T>;
			let settled = false;
			await prisma.$transaction(async (tx) => {
				await lockSessions(tx, mine.demoSessionId, [sessionId]);
				pending = run().finally(() => {
					settled = true;
				});
				await new Promise((resolve) => setTimeout(resolve, 300));
				expect(settled, "the write waits for the session lock").toBe(false);
				const booking = await tx.booking.create({ data: { demoSessionId: mine.demoSessionId, classSessionId: sessionId } });
				const dog = await tx.dog.findFirstOrThrow({ where: { ownerUserId: mine.ownerId } });
				await tx.bookingDog.create({
					data: { demoSessionId: mine.demoSessionId, bookingId: booking.id, classSessionId: sessionId, dogId: dog.id },
				});
			});
			return pending;
		}

		it("lets a booking made just before an edit win", async () => {
			const special = await added();
			expect(await afterABooking(special.id, () => edit(special.id, { date: "2026-06-06" }))).toMatchObject(BOOKED);
			expect(await row(special.id)).toMatchObject({ startsAt: special.startsAt });
		});

		it("lets a booking made just before a removal win", async () => {
			const special = await added();
			expect(await afterABooking(special.id, () => removeSpecial(special.id))).toMatchObject(BOOKED_REMOVE);
			expect(await prisma.bookingDog.count({ where: { classSessionId: special.id } })).toBe(1);
		});
	});

	describe("class type edits and removal", () => {
		/** Removes the class's weekly slots, so only its special stands in the way of removing it. */
		async function withoutSlots(classTypeId: string) {
			const slots = await prisma.weeklySlot.findMany({ where: { demoSessionId: mine.demoSessionId, classTypeId } });
			for (const slot of slots) expect(await removeSlot(slot.id)).toMatchObject({ ok: true });
		}
		const newClass = () =>
			prisma.classType.create({
				data: {
					demoSessionId: mine.demoSessionId,
					slug: "one-off",
					name: "One-off",
					blurb: "x",
					whoFor: "",
					ownerNote: "",
					durationMinutes: 45,
					capacity: 8,
					imagePath: "/x",
					imageAlt: "x",
					position: 10,
				},
			});

		it("leaves a special's length and capacity alone, and it never blocks the class type's new ones", async () => {
			const type = await newClass();
			const special = await makeSpecial(mine, { classTypeId: type.id, capacity: 8, minutes: 90 });
			await bookDogs(mine, special.id, 5);
			const unbooked = await makeSpecial(mine, {
				title: "Empty",
				classTypeId: type.id,
				startsAt: new Date(NOW.getTime() + 96 * HOUR),
				minutes: 90,
				capacity: 8,
			});
			const result = await updateClassType(
				type.id,
				undefined,
				formData(classTypeValues({ name: type.name, capacity: "2", durationMinutes: "20" })),
			);
			expect(result).toMatchObject({ ok: true });
			expect(await row(special.id)).toEqual(special);
			expect(await row(unbooked.id)).toEqual(unbooked);
		});

		it("leaves the seeded special alone when its class type's capacity and length change", async () => {
			const special = await seededSpecial(mine);
			const type = await prisma.classType.findUniqueOrThrow({ where: { id: special.classTypeId } });
			const result = await updateClassType(
				type.id,
				undefined,
				formData(classTypeValues({ name: type.name, capacity: "30", durationMinutes: "20" })),
			);
			expect(result).toMatchObject({ ok: true });
			expect(await row(special.id)).toEqual(special);
		});

		it("refuses removal while an upcoming special uses the class", async () => {
			const special = await seededSpecial(mine);
			await withoutSlots(special.classTypeId);
			expect(await removeClassType(special.classTypeId)).toMatchObject({ ok: false, code: "CONFLICT", message: CLASS_HAS_SPECIAL });
			expect((await prisma.classType.findUniqueOrThrow({ where: { id: special.classTypeId } })).archivedAt).toBeNull();
		});

		it.each([
			["started", { startsAt: new Date(NOW.getTime() - 2 * HOUR) }],
			["cancelled", { cancelledAt: NOW }],
		])("archives the class type behind a %s special", async (_name, over) => {
			const type = await newClass();
			const special = await makeSpecial(mine, { classTypeId: type.id, ...over });
			expect(await removeClassType(type.id)).toMatchObject({ ok: true });
			expect((await prisma.classType.findUniqueOrThrow({ where: { id: type.id } })).archivedAt).not.toBeNull();
			expect(await row(special.id)).toEqual(special);
		});
	});

	describe("admin reads", () => {
		it("lists running, upcoming specials soonest first, with what the tab and form need", async () => {
			const seeded = await seededSpecial(mine);
			const soon = await makeSpecial(mine, { capacity: 4 });
			await makeSpecial(mine, { title: "Cancelled", cancelledAt: NOW });
			await makeSpecial(mine, { title: "Started", startsAt: new Date(NOW.getTime() - HOUR) });
			await makeSpecial(other, { title: "Theirs" });
			const list = await listAdminSpecials(NOW);
			expect(list.map((s) => s.id)).toEqual([soon.id, seeded.id]);
			expect(list[0]).toMatchObject({
				title: "Solstice Stretch",
				note: "Bring a lantern.",
				capacity: 4,
				bookedDogs: 0,
				locked: false,
				classType: { id: doga.id, name: doga.name },
				instructor: { name: "Tess Freeman" },
			});
			expect(list[1]).toMatchObject({ title: "The Long Lie Down", bookedDogs: 5, locked: true });
		});

		it("offers dates from today to the end of the demo's window", async () => {
			expect(await getSpecialDateRange(NOW)).toEqual({ min: "2026-06-03", max: "2026-07-01" });
		});

		it("names a special by its title on the week and session pages, with its class and note", async () => {
			const special = await makeSpecial(mine);
			const week = await listAdminWeekSessions(NOW, new Date(NOW.getTime() + 72 * HOUR));
			expect(week.find((s) => s.id === special.id)).toMatchObject({
				className: "Solstice Stretch",
				special: { classTypeName: doga.name },
			});
			for (const weekly of week.filter((s) => s.id !== special.id)) expect(weekly.special).toBeUndefined();
			expect(await findAdminSession(special.id)).toMatchObject({
				className: "Solstice Stretch",
				special: { classTypeName: doga.name, note: "Bring a lantern." },
			});
		});

		it("refuses an owner", async () => {
			auth.mockResolvedValue(sessionFor(mine, "OWNER"));
			await expect(listAdminSpecials(NOW)).rejects.toThrow();
			await expect(getSpecialDateRange(NOW)).rejects.toThrow();
		});
	});

	it("holds every session to exactly one of a weekly slot or a title", async () => {
		const weekly = await prisma.classSession.findFirstOrThrow({
			where: { demoSessionId: mine.demoSessionId, weeklySlotId: { not: null } },
		});
		await expect(prisma.classSession.update({ where: { id: weekly.id }, data: { title: "Both" } })).rejects.toThrow();
		await expect(prisma.classSession.update({ where: { id: weekly.id }, data: { weeklySlotId: null } })).rejects.toThrow();
	});
});
