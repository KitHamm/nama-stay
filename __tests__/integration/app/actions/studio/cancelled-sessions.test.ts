import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { auth, cookieSet } = vi.hoisted(() => ({ auth: vi.fn(), cookieSet: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/auth", () => ({ auth }));
vi.mock("next-auth", () => ({ CredentialsSignin: class CredentialsSignin extends Error {} }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/headers", () => ({ cookies: async () => ({ set: cookieSet }) }));
vi.mock("next/server", () => ({ connection: async () => undefined }));
vi.mock("next/navigation", () => ({
	redirect: (to: string) => {
		throw new Error(`REDIRECT:${to}`);
	},
}));
vi.mock("@kithamm/logger", () => ({ createLogger: () => ({ info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() }) }));

const { prisma } = await import("@/lib/prisma");
const { cancelSession } = await import("@/app/actions/studio/sessions");
const { bookSession, cancelBooking } = await import("@/app/actions/bookings");
const { joinWaitlist, claimSpots, declineSpots } = await import("@/app/actions/waitlist");
const { cancelBookingAsStudio } = await import("@/app/actions/studio/bookings");
const { markAttendance } = await import("@/app/actions/attendance");
const { removeDog } = await import("@/app/actions/dogs");
const { updateSlot, removeSlot } = await import("@/app/actions/studio/slots");
const { updateClassType } = await import("@/app/actions/studio/class-types");
const { expireHolds } = await import("@/lib/waitlist/expire-holds");
const { bookingFlashMessage } = await import("@/lib/bookings/flash");
const { findAdminSession, listAdminWeekSessions } = await import("@/lib/dal/admin");
const { findBookingSession, findSessionIdBySlot, listAlternativeSessions, listOwnerBookings, listOwnerWaitlist } =
	await import("@/lib/dal/bookings");
const { listUpcomingSessions } = await import("@/lib/dal/studio");
const { slotRemovedMessage, slotSavedMessage } = await import("@/lib/admin/studio-rules");
const { resetDatabase } = await import("../../../../utils/db");
const { NOW, bookDogs, classTypeValues, formData, sessionFor } = await import("../../../../utils/studio");
const { addEntry, at, entriesOf, inbox, makeSession, makeWaitlistStudio } = await import("../../../../utils/waitlist");
type Studio = Awaited<ReturnType<typeof makeWaitlistStudio>>;

const CANCELLED_MESSAGE = "This session has been cancelled.";
const WAS_CANCELLED = { ok: false, code: "CONFLICT", message: "This session was cancelled." };
const REFUSED = { ok: false, message: CANCELLED_MESSAGE, payload: { problem: { kind: "cancelled" } } };
const FLASH = { tone: "info", title: CANCELLED_MESSAGE, body: "The studio cancelled it." };

describe("a cancelled session, afterwards", () => {
	let studio: Studio;

	const asOwner = () => auth.mockResolvedValue(sessionFor(studio, "OWNER"));
	const asAdmin = () => auth.mockResolvedValue(sessionFor(studio, "ADMIN"));
	const flash = () => bookingFlashMessage(cookieSet.mock.calls.at(-1)?.[1]);
	const row = (id: string) => prisma.classSession.findUniqueOrThrow({ where: { id } });

	async function cancel(sessionId: string) {
		asAdmin();
		expect(await cancelSession(sessionId)).toMatchObject({ ok: true });
		await prisma.demoEmail.deleteMany({});
		asOwner();
	}

	async function bookOwner(sessionId: string, dogIds: string[]) {
		const booking = await prisma.booking.create({
			data: { demoSessionId: studio.demoSessionId, classSessionId: sessionId, ownerUserId: studio.ownerId },
		});
		await prisma.bookingDog.createMany({
			data: dogIds.map((dogId) => ({ demoSessionId: studio.demoSessionId, bookingId: booking.id, classSessionId: sessionId, dogId })),
		});
		return booking;
	}

	const dogForm = (dogIds: string[], extra: Record<string, string> = {}) => {
		const data = formData(extra);
		for (const id of dogIds) data.append("dog", id);
		return data;
	};

	beforeEach(async () => {
		vi.restoreAllMocks();
		vi.clearAllMocks();
		await resetDatabase();
		vi.useFakeTimers({ toFake: ["Date"] });
		vi.setSystemTime(NOW);
		studio = await makeWaitlistStudio("ip-1");
		asOwner();
	});
	afterEach(() => vi.useRealTimers());

	describe("stale pages are refused and change nothing", () => {
		it("refuses a booking", async () => {
			const session = await makeSession(studio);
			await cancel(session.id);

			expect(await bookSession(session.id, undefined, dogForm([studio.biscuit]))).toMatchObject(REFUSED);

			expect(await prisma.booking.count({ where: { classSessionId: session.id } })).toBe(0);
			expect(await inbox(studio)).toEqual([]);
		});

		it("refuses joining the waitlist of a session that was full", async () => {
			const session = await makeSession(studio, { capacity: 1 });
			await bookDogs(studio, session.id, 1);
			await cancel(session.id);

			expect(await joinWaitlist(session.id, undefined, dogForm([studio.biscuit]))).toMatchObject(REFUSED);

			expect(await entriesOf(session.id)).toEqual([]);
		});

		it.each([
			["before the shown hold deadline", at(2)],
			["after the shown hold deadline", at(-1)],
		])("refuses a claim %s as cancelled", async (_label, shown) => {
			const session = await makeSession(studio, { capacity: 1 });
			await addEntry(studio, session.id, studio.biscuit, { until: at(2) });
			await cancel(session.id);

			const form = dogForm([studio.biscuit], { [`until:${studio.biscuit}`]: shown.toISOString() });
			expect(await claimSpots(session.id, undefined, form)).toMatchObject(REFUSED);

			expect(await prisma.booking.count({ where: { classSessionId: session.id } })).toBe(0);
			expect(await inbox(studio)).toEqual([]);
		});

		it("answers a decline with the cancelled message", async () => {
			const session = await makeSession(studio, { capacity: 1 });
			await addEntry(studio, session.id, studio.biscuit, { until: at(2) });
			await cancel(session.id);

			await expect(declineSpots(session.id, [studio.biscuit])).rejects.toThrow("REDIRECT:/account");

			expect(flash()).toEqual(FLASH);
			expect(await inbox(studio)).toEqual([]);
		});

		it.each([
			["before the start", 0],
			["after the start", 72],
		])("refuses the owner's Cancel %s, keeping the booking and sending nothing", async (_label, hoursLater) => {
			const session = await makeSession(studio);
			const booking = await bookOwner(session.id, [studio.biscuit, studio.juniper]);
			await cancel(session.id);
			vi.setSystemTime(at(hoursLater));

			await expect(cancelBooking(booking.id)).rejects.toThrow("REDIRECT:/account");

			expect(flash()).toEqual(FLASH);
			expect(await prisma.booking.count({ where: { id: booking.id } })).toBe(1);
			expect(await prisma.bookingDog.count({ where: { bookingId: booking.id } })).toBe(2);
			expect(await inbox(studio)).toEqual([]);
		});

		it("refuses the studio cancelling one of its bookings", async () => {
			const session = await makeSession(studio);
			const booking = await bookOwner(session.id, [studio.biscuit]);
			await cancel(session.id);
			asAdmin();

			expect(await cancelBookingAsStudio(booking.id)).toMatchObject(WAS_CANCELLED);

			expect(await prisma.booking.count({ where: { id: booking.id } })).toBe(1);
			expect(await inbox(studio)).toEqual([]);
		});

		it.each([
			["before the start", 0],
			["once the start time has passed", 49],
		])("refuses attendance %s", async (_label, hoursLater) => {
			const session = await makeSession(studio);
			const [bookingDogId] = await bookDogs(studio, session.id, 1);
			await cancel(session.id);
			asAdmin();
			vi.setSystemTime(at(hoursLater));

			expect(await markAttendance(bookingDogId, "PRESENT")).toMatchObject(WAS_CANCELLED);

			expect((await prisma.bookingDog.findUniqueOrThrow({ where: { id: bookingDogId } })).attendance).toBeNull();
		});

		it("is ignored by the hold job, even with a lapsed place left on it", async () => {
			const session = await makeSession(studio, { capacity: 1 });
			await cancel(session.id);
			await addEntry(studio, session.id, studio.biscuit, { until: at(-1) });
			await addEntry(studio, session.id, studio.juniper);

			await expireHolds(NOW);

			expect(await entriesOf(session.id)).toEqual([
				{ dogId: studio.biscuit, until: at(-1) },
				{ dogId: studio.juniper, until: null },
			]);
			expect(await inbox(studio)).toEqual([]);
		});
	});

	describe("removing a dog", () => {
		it("deletes its row in an upcoming cancelled session, and the booking left empty", async () => {
			const alone = await makeSession(studio);
			const shared = await makeSession(studio);
			const own = await bookOwner(alone.id, [studio.biscuit]);
			const both = await bookOwner(shared.id, [studio.biscuit, studio.juniper]);
			await cancel(alone.id);
			await cancel(shared.id);
			await prisma.bookingDog.deleteMany({ where: { dogId: studio.biscuit, classSessionId: { notIn: [alone.id, shared.id] } } });

			await expect(removeDog(studio.biscuit)).rejects.toThrow("REDIRECT:/dogs");

			expect(await prisma.booking.count({ where: { id: own.id } })).toBe(0);
			expect(await prisma.bookingDog.findMany({ where: { bookingId: both.id }, select: { dogId: true } })).toEqual([
				{ dogId: studio.juniper },
			]);
			expect(await prisma.dog.count({ where: { id: studio.biscuit } })).toBe(0);
		});

		it("keeps its row in a past cancelled session and soft-deletes the dog", async () => {
			const session = await makeSession(studio);
			const booking = await bookOwner(session.id, [studio.biscuit]);
			await cancel(session.id);
			vi.setSystemTime(at(72));

			await expect(removeDog(studio.biscuit)).rejects.toThrow("REDIRECT:/dogs");

			expect(await prisma.bookingDog.count({ where: { bookingId: booking.id } })).toBe(1);
			expect((await prisma.dog.findUniqueOrThrow({ where: { id: studio.biscuit } })).removedAt).not.toBeNull();
		});
	});

	describe("schedule and class type edits", () => {
		/** A slot with at least three upcoming sessions, emptied of the seeded bookings. */
		async function slotWithSessions() {
			const slot = await prisma.weeklySlot.findFirstOrThrow({
				where: { demoSessionId: studio.demoSessionId, weekday: "THURSDAY", archivedAt: null },
			});
			await prisma.booking.deleteMany({ where: { classSession: { weeklySlotId: slot.id, startsAt: { gt: NOW } } } });
			const upcoming = await prisma.classSession.findMany({
				where: { weeklySlotId: slot.id, startsAt: { gt: NOW } },
				orderBy: { startsAt: "asc" },
			});
			expect(upcoming.length).toBeGreaterThanOrEqual(3);
			return { slot, upcoming };
		}
		type Slot = Awaited<ReturnType<typeof slotWithSessions>>["slot"];
		const slotForm = (slot: Slot, over: Record<string, string> = {}) =>
			formData({
				weekday: slot.weekday,
				startTime: slot.startTime,
				classTypeId: slot.classTypeId,
				instructorId: slot.instructorId,
				...over,
			});
		const atStart = (slotId: string, startsAt: Date) => prisma.classSession.findMany({ where: { weeklySlotId: slotId, startsAt } });
		const otherInstructor = async (slot: Slot) =>
			(
				await prisma.instructor.findFirstOrThrow({
					where: { demoSessionId: studio.demoSessionId, id: { not: slot.instructorId } },
					orderBy: { position: "desc" },
				})
			).id;

		it("keeps cancelled sessions, booked or empty, through an edit, and counts only running booked ones", async () => {
			const { slot, upcoming } = await slotWithSessions();
			const [running, booked, empty] = upcoming;
			await bookDogs(studio, running.id, 1);
			await bookDogs(studio, booked.id, 2);
			await cancel(booked.id);
			await cancel(empty.id);
			const before = [await row(booked.id), await row(empty.id)];
			asAdmin();

			const result = await updateSlot(slot.id, undefined, slotForm(slot, { instructorId: await otherInstructor(slot) }));

			expect(result).toMatchObject({ ok: true, message: slotSavedMessage(upcoming.length - 3, 1) });
			expect([await row(booked.id), await row(empty.id)]).toEqual(before);
			expect(await atStart(slot.id, booked.startsAt)).toHaveLength(1);
			expect(await atStart(slot.id, empty.startsAt)).toHaveLength(1);
			expect(await prisma.bookingDog.count({ where: { classSessionId: booked.id } })).toBe(2);
		});

		it("makes a new, bookable session on the same date when the slot moves", async () => {
			const { slot, upcoming } = await slotWithSessions();
			const [first] = upcoming;
			await cancel(first.id);
			asAdmin();

			expect(await updateSlot(slot.id, undefined, slotForm(slot, { startTime: "06:15" }))).toMatchObject({ ok: true });

			const day = first.startsAt.toISOString().slice(0, 10);
			const sameDay = await prisma.classSession.findMany({
				where: { weeklySlotId: slot.id, startsAt: { gte: new Date(`${day}T00:00:00Z`), lt: new Date(`${day}T23:59:59Z`) } },
				orderBy: { startsAt: "asc" },
			});
			expect(sameDay).toHaveLength(2);
			const moved = sameDay.find((session) => session.id !== first.id)!;
			expect(moved.startsAt).toEqual(new Date(`${day}T05:15:00Z`));
			expect(moved.cancelledAt).toBeNull();
			expect((await row(first.id)).startsAt).toEqual(first.startsAt);
			asOwner();
			await expect(bookSession(moved.id, undefined, dogForm([studio.biscuit]))).rejects.toThrow("REDIRECT:/account");
		});

		it("archives a removed slot while only a cancelled session remains, without calling it booked", async () => {
			const { slot, upcoming } = await slotWithSessions();
			await prisma.classSession.deleteMany({ where: { weeklySlotId: slot.id, startsAt: { lte: NOW }, bookingDogs: { none: {} } } });
			await prisma.booking.deleteMany({ where: { classSession: { weeklySlotId: slot.id, startsAt: { lte: NOW } } } });
			await prisma.classSession.deleteMany({ where: { weeklySlotId: slot.id, startsAt: { lte: NOW } } });
			await cancel(upcoming[1].id);
			asAdmin();

			expect(await removeSlot(slot.id)).toMatchObject({ ok: true, message: slotRemovedMessage(0) });

			expect((await prisma.weeklySlot.findUniqueOrThrow({ where: { id: slot.id } })).archivedAt).not.toBeNull();
			const left = await prisma.classSession.findMany({ where: { weeklySlotId: slot.id } });
			expect(left.map((session) => session.id)).toEqual([upcoming[1].id]);
		});

		/** A class type with no bookings on upcoming sessions, one session cancelled holding three dogs. */
		async function classWithCancelled() {
			const type = await prisma.classType.findFirstOrThrow({ where: { demoSessionId: studio.demoSessionId, slug: "doga" } });
			await prisma.booking.deleteMany({ where: { classSession: { classTypeId: type.id, startsAt: { gt: NOW } } } });
			const [cancelled, running] = await prisma.classSession.findMany({
				where: { classTypeId: type.id, startsAt: { gt: NOW } },
				orderBy: { startsAt: "asc" },
			});
			await bookDogs(studio, cancelled.id, 3);
			await cancel(cancelled.id);
			asAdmin();
			return { type, cancelled, running };
		}
		const typeForm = (type: { name: string; blurb: string; durationMinutes: number }, over: Record<string, string>) =>
			formData(
				classTypeValues({
					name: type.name,
					blurb: type.blurb,
					durationMinutes: String(type.durationMinutes),
					capacity: "2",
					...over,
				}),
			);

		it("accepts a capacity below a cancelled session's booked dogs and leaves its capacity and end alone", async () => {
			const { type, cancelled, running } = await classWithCancelled();

			const result = await updateClassType(
				type.id,
				undefined,
				typeForm(type, { name: "Renamed Class", durationMinutes: String(type.durationMinutes + 15) }),
			);

			expect(result).toMatchObject({ ok: true });
			expect(await row(cancelled.id)).toMatchObject({ capacity: cancelled.capacity, endsAt: cancelled.endsAt });
			expect((await row(running.id)).capacity).toBe(2);
			asOwner();
			expect((await findBookingSession(cancelled.id))?.classType.name).toBe("Renamed Class");
		});

		it("still refuses a capacity below a running session's booked dogs", async () => {
			const { type, running } = await classWithCancelled();
			await bookDogs(studio, running.id, 3);

			expect(await updateClassType(type.id, undefined, typeForm(type, {}))).toMatchObject({ ok: false });

			expect((await row(running.id)).capacity).toBe(running.capacity);
		});
	});

	describe("reads", () => {
		it("marks it on the timetable for the owner, and not for a signed-out visitor", async () => {
			const session = await makeSession(studio);
			await cancel(session.id);

			const mine = await listUpcomingSessions(NOW);
			expect(mine.find((s) => s.id === session.id)?.cancelled).toBe(true);
			expect(mine.filter((s) => s.cancelled)).toHaveLength(1);

			auth.mockResolvedValue(null);
			expect((await listUpcomingSessions(NOW)).some((s) => "cancelled" in s)).toBe(false);
		});

		it("marks the booking page's session and never offers it as an alternative", async () => {
			const type = await prisma.classType.findFirstOrThrow({ where: { demoSessionId: studio.demoSessionId, slug: "doga" } });
			await prisma.booking.deleteMany({ where: { classSession: { classTypeId: type.id, startsAt: { gt: NOW } } } });
			const [first, second] = await prisma.classSession.findMany({
				where: { classTypeId: type.id, startsAt: { gt: NOW } },
				orderBy: { startsAt: "asc" },
			});
			await cancel(first.id);

			expect((await findBookingSession(first.id))?.cancelled).toBe(true);
			expect((await findBookingSession(second.id))?.cancelled).toBeFalsy();
			const others = await listAlternativeSessions((await findBookingSession(second.id))!, NOW);
			expect(others.length).toBeGreaterThan(0);
			expect(others.map((s) => s.id)).not.toContain(first.id);
		});

		it("leads a slot link to the cancelled session", async () => {
			const session = await makeSession(studio);
			await cancel(session.id);
			const slot = await prisma.weeklySlot.findUniqueOrThrow({ where: { id: session.weeklySlotId! } });
			expect(await findSessionIdBySlot(slot.slug, session.startsAt)).toBe(session.id);
		});

		it("shows the booking as cancelled in Upcoming, then Past, with nothing left on the waitlist", async () => {
			const session = await makeSession(studio, { capacity: 1 });
			const booking = await bookOwner(session.id, [studio.biscuit]);
			await addEntry(studio, session.id, studio.juniper);
			await cancel(session.id);

			const before = await listOwnerBookings(NOW);
			expect(before.upcoming.find((b) => b.id === booking.id)?.cancelled).toBe(true);
			expect((await listOwnerWaitlist(NOW)).filter((entry) => entry.sessionId === session.id)).toEqual([]);

			const after = await listOwnerBookings(at(49));
			expect(after.upcoming.map((b) => b.id)).not.toContain(booking.id);
			expect(after.past.find((b) => b.id === booking.id)?.cancelled).toBe(true);
		});

		it("keeps the attendees on the admin's session and marks the week", async () => {
			const session = await makeSession(studio, { capacity: 3 });
			await bookDogs(studio, session.id, 2);
			await addEntry(studio, session.id, studio.juniper);
			await cancel(session.id);
			asAdmin();

			expect(await findAdminSession(session.id)).toMatchObject({ cancelled: true, waitlist: [] });
			expect((await findAdminSession(session.id))?.attendees).toHaveLength(2);
			const week = await listAdminWeekSessions(NOW, at(24 * 60));
			expect(week.find((s) => s.id === session.id)?.cancelled).toBe(true);
			expect(week.filter((s) => s.cancelled)).toHaveLength(1);
		});
	});
});
