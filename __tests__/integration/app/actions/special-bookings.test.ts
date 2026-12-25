import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { auth, cookieSet } = vi.hoisted(() => ({ auth: vi.fn(), cookieSet: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/auth", () => ({ auth }));
vi.mock("next-auth", () => ({ CredentialsSignin: class CredentialsSignin extends Error {} }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/server", () => ({ connection: async () => undefined }));
vi.mock("next/headers", () => ({ cookies: async () => ({ set: cookieSet }) }));
vi.mock("next/navigation", () => ({
	redirect: (to: string) => {
		throw new Error(`REDIRECT:${to}`);
	},
	notFound: () => {
		throw new Error("NOT_FOUND");
	},
}));
vi.mock("@kithamm/logger", () => ({ createLogger: () => ({ info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() }) }));

const { prisma } = await import("@/lib/prisma");
const { bookSession, cancelBooking } = await import("@/app/actions/bookings");
const { joinWaitlist, claimSpots } = await import("@/app/actions/waitlist");
const { cancelBookingAsStudio } = await import("@/app/actions/studio/bookings");
const { cancelSession } = await import("@/app/actions/studio/sessions");
const { expireHolds } = await import("@/lib/waitlist/expire-holds");
const { lockSessions } = await import("@/lib/bookings/session-locks");
const { specialDetailsKey, SHOWN_DETAILS_FIELD } = await import("@/lib/bookings/booking-rules");
const { findBookingSession, findSessionIdByTemplateSlug, listAlternativeSessions, listOwnerBookings, listOwnerWaitlist } =
	await import("@/lib/dal/bookings");
const { default: BookBySlotPage } = await import("@/app/book/page");
const { resetDatabase } = await import("../../../utils/db");
const { NOW, HOUR, bookDogs, sessionFor } = await import("../../../utils/studio");
const { addEntry, inbox, makeWaitlistStudio } = await import("../../../utils/waitlist");
const { classTypeBySlug, makeSpecial, seededSpecial } = await import("../../../utils/specials");
type Studio = Awaited<ReturnType<typeof makeWaitlistStudio>>;

const TITLE = "Solstice Stretch";
const NOTE = "Bring a lantern.";
const CHANGED = { kind: "changed" };
const GONE = { ok: false, code: "NOT_FOUND", message: "This session is no longer on the timetable." };

describe("booking a special session", () => {
	let studio: Studio;
	let other: Studio;

	beforeEach(async () => {
		vi.clearAllMocks();
		await resetDatabase();
		vi.useFakeTimers({ toFake: ["Date"] });
		vi.setSystemTime(NOW);
		studio = await makeWaitlistStudio("ip-1");
		other = await makeWaitlistStudio("ip-2");
		asOwner();
	});
	afterEach(() => vi.useRealTimers());

	const asOwner = () => auth.mockResolvedValue(sessionFor(studio, "OWNER"));
	const asAdmin = () => auth.mockResolvedValue(sessionFor(studio, "ADMIN"));

	const form = (dogIds: string[], shown?: string) => {
		const data = new FormData();
		for (const id of dogIds) data.append("dog", id);
		if (shown !== undefined) data.set(SHOWN_DETAILS_FIELD, shown);
		return data;
	};
	const book = (sessionId: string, shown?: string) => bookSession(sessionId, undefined, form([studio.biscuit], shown));
	const booked = async (sessionId: string, shown?: string) => expect(book(sessionId, shown)).rejects.toThrow("REDIRECT:/account");
	const dogsIn = (classSessionId: string) => prisma.bookingDog.count({ where: { classSessionId } });
	const shownFor = async (sessionId: string) => (await findBookingSession(sessionId))!.special!.detailsKey;
	// The clock is frozen, so every email has the same send time: find one by its subject, never by position.
	const mailAbout = async (subject: RegExp) => {
		const found = (await inbox(studio)).filter((mail) => subject.test(mail.subject));
		expect(found, `one email matching ${subject}`).toHaveLength(1);
		return found[0];
	};
	const text = (mail: { subject: string; paragraphs: string[] }) => [mail.subject, ...mail.paragraphs].join("\n");

	/** The mail is about the title, not the class, and never carries the note. */
	function expectNamed(mail: { subject: string; paragraphs: string[] }, subjectStart: string) {
		expect(mail.subject.startsWith(`${subjectStart}: ${TITLE}, `)).toBe(true);
		expect(text(mail)).not.toContain(NOTE);
		expect(text(mail)).not.toContain("Lantern class");
	}

	/** A special whose class type has a name that can't be confused with its title. */
	async function special(over: Parameters<typeof makeSpecial>[1] = {}) {
		const doga = await classTypeBySlug(studio, "doga");
		await prisma.classType.update({ where: { id: doga.id }, data: { name: "Lantern class" } });
		return makeSpecial(studio, { title: TITLE, note: NOTE, classTypeId: doga.id, ...over });
	}

	describe("the title everywhere the session is named", () => {
		it("uses it in the confirmation, the flash, My bookings and the cancellation email", async () => {
			const session = await special();
			await booked(session.id, await shownFor(session.id));
			const confirmation = await mailAbout(/^Booking confirmed/);
			expectNamed(confirmation, "Booking confirmed");
			expect(confirmation.paragraphs.join(" ")).toContain(`booked into ${TITLE} with Tess Freeman`);
			expect(JSON.stringify(cookieSet.mock.calls)).toContain("Solstice");

			const { upcoming } = await listOwnerBookings(NOW);
			expect(upcoming.map((b) => b.className)).toEqual([TITLE]);
			const later = await listOwnerBookings(new Date(session.endsAt.getTime() + HOUR));
			expect(later.past.map((b) => b.className)).toEqual([TITLE]);

			await expect(cancelBooking(upcoming[0].id)).rejects.toThrow("REDIRECT:/account");
			expectNamed(await mailAbout(/^Booking cancelled/), "Booking cancelled");
		});

		it("uses it when the studio cancels one booking, and when it cancels the session", async () => {
			const session = await special();
			await booked(session.id);
			const booking = await prisma.booking.findFirstOrThrow({ where: { classSessionId: session.id } });
			asAdmin();
			expect(await cancelBookingAsStudio(booking.id)).toMatchObject({ ok: true });
			expectNamed(await mailAbout(/^Booking cancelled/), "Booking cancelled");

			asOwner();
			await booked(session.id);
			asAdmin();
			expect(await cancelSession(session.id)).toMatchObject({ ok: true });
			expectNamed(await mailAbout(/^Session cancelled/), "Session cancelled");

			asOwner();
			expect((await listOwnerBookings(NOW)).upcoming).toMatchObject([{ className: TITLE, cancelled: true }]);
		});

		it("uses it in the waitlist, the spot held email, the claim and the hold ended email", async () => {
			const session = await special({ capacity: 1 });
			await bookDogs(studio, session.id, 1);
			await expect(joinWaitlist(session.id, undefined, form([studio.biscuit]))).rejects.toThrow("REDIRECT:/account");
			expect((await listOwnerWaitlist(NOW)).map((w) => w.className)).toEqual([TITLE]);

			const regular = await prisma.booking.findFirstOrThrow({ where: { classSessionId: session.id } });
			asAdmin();
			expect(await cancelBookingAsStudio(regular.id)).toMatchObject({ ok: true });
			const held = await mailAbout(/held for Biscuit/i);
			expect(held.subject).toContain(`: ${TITLE}, `);
			expect(text(held)).not.toContain(NOTE);
			expect(text(held)).not.toContain("Lantern class");

			const entry = await prisma.waitlistEntry.findFirstOrThrow({ where: { classSessionId: session.id } });
			vi.setSystemTime(new Date(entry.holdExpiresAt!.getTime() + 1000));
			await expireHolds();
			expectNamed(await mailAbout(/^Hold ended/), "Hold ended");
		});

		it("uses it when a held spot is claimed", async () => {
			const session = await special({ capacity: 1 });
			await addEntry(studio, session.id, studio.biscuit, { until: new Date(NOW.getTime() + HOUR) });
			await expect(claimSpots(session.id, undefined, form([studio.biscuit]))).rejects.toThrow("REDIRECT:/account");
			expectNamed(await mailAbout(/^Booking confirmed/), "Booking confirmed");
			expect(JSON.stringify(cookieSet.mock.calls)).toContain("Solstice");
		});

		it("keeps the class name for a weekly session", async () => {
			const weekly = await prisma.classSession.findFirstOrThrow({
				where: { demoSessionId: studio.demoSessionId, weeklySlotId: { not: null }, startsAt: { gt: NOW } },
				include: { classType: true },
				orderBy: { startsAt: "desc" },
			});
			await prisma.booking.deleteMany({ where: { classSessionId: weekly.id } });
			await booked(weekly.id);
			expect((await mailAbout(/^Booking confirmed/)).subject).toContain(`: ${weekly.classType.name}, `);
			expect((await listOwnerBookings(NOW)).upcoming[0].className).toBe(weekly.classType.name);
			expect((await findBookingSession(weekly.id))?.special).toBeUndefined();
		});
	});

	describe("a special that changed after its page was shown", () => {
		it("gives the page its title, note, own capacity and the details it must send back", async () => {
			const session = await special({ capacity: 4 });
			expect(await findBookingSession(session.id)).toMatchObject({
				capacity: 4,
				spotsLeft: 4,
				special: { title: TITLE, note: NOTE, detailsKey: specialDetailsKey(session) },
			});
		});

		it.each([
			["start", () => ({ startsAt: new Date(NOW.getTime() + 49 * HOUR) })],
			["length", () => ({ endsAt: new Date(NOW.getTime() + 50 * HOUR) })],
			["class", async () => ({ classTypeId: (await classTypeBySlug(studio, "puppy-flow")).id })],
			[
				"instructor",
				async () => ({
					instructorId: (await prisma.instructor.findFirstOrThrow({ where: { demoSessionId: studio.demoSessionId } })).id,
				}),
			],
		])("books nothing when the %s changed, then books from the new details", async (_what, change) => {
			const session = await special();
			const shown = await shownFor(session.id);
			await prisma.classSession.update({ where: { id: session.id }, data: await change() });
			const result = await book(session.id, shown);
			expect(result).toMatchObject({ ok: false, payload: { problem: CHANGED } });
			expect(await dogsIn(session.id)).toBe(0);
			expect(await inbox(studio)).toEqual([]);
			await booked(session.id, await shownFor(session.id));
			expect(await dogsIn(session.id)).toBe(1);
		});

		it("still books when only the title and note changed", async () => {
			const session = await special();
			const shown = await shownFor(session.id);
			await prisma.classSession.update({ where: { id: session.id }, data: { title: "Renamed", note: null } });
			await booked(session.id, shown);
			expect(await dogsIn(session.id)).toBe(1);
		});

		/** Books while another transaction holds the row lock and then changes the row. */
		async function bookAfter(
			sessionId: string,
			change: (tx: Parameters<Parameters<typeof prisma.$transaction>[0]>[0]) => Promise<unknown>,
		) {
			const shown = await shownFor(sessionId);
			let pending!: ReturnType<typeof book>;
			let settled = false;
			await prisma.$transaction(async (tx) => {
				await lockSessions(tx, studio.demoSessionId, [sessionId]);
				pending = book(sessionId, shown);
				void pending.finally(() => {
					settled = true;
				});
				await new Promise((resolve) => setTimeout(resolve, 300));
				expect(settled, "the booking waits for the session lock").toBe(false);
				await change(tx);
			});
			return pending;
		}

		it("refuses a booking that lands just after an edit", async () => {
			const session = await special();
			const result = await bookAfter(session.id, (tx) =>
				tx.classSession.update({ where: { id: session.id }, data: { startsAt: new Date(NOW.getTime() + 49 * HOUR) } }),
			);
			expect(result).toMatchObject({ ok: false, payload: { problem: CHANGED } });
			expect(await dogsIn(session.id)).toBe(0);
		});

		it("answers that the session is gone for a booking that lands just after a removal", async () => {
			const session = await special();
			const result = await bookAfter(session.id, (tx) => tx.classSession.delete({ where: { id: session.id } }));
			expect(result).toMatchObject(GONE);
			expect(await prisma.booking.count({ where: { classSessionId: session.id } })).toBe(0);
		});
	});

	describe("other sessions of the class", () => {
		it("never lists a special, and offers the weekly ones from a special's own page", async () => {
			const doga = await classTypeBySlug(studio, "doga");
			const first = await makeSpecial(studio, { classTypeId: doga.id });
			const second = await makeSpecial(studio, { classTypeId: doga.id, startsAt: new Date(NOW.getTime() + 72 * HOUR) });
			const weekly = await prisma.classSession.findFirstOrThrow({
				where: { demoSessionId: studio.demoSessionId, classTypeId: doga.id, weeklySlotId: { not: null }, startsAt: { gt: NOW } },
				orderBy: { startsAt: "desc" },
			});
			const ids = new Set(
				(
					await prisma.classSession.findMany({
						where: { demoSessionId: studio.demoSessionId, weeklySlotId: { not: null } },
						select: { id: true },
					})
				).map((s) => s.id),
			);
			for (const from of [first.id, weekly.id]) {
				const others = await listAlternativeSessions({ id: from, classTypeId: doga.id }, NOW);
				expect(others.length).toBeGreaterThan(0);
				for (const s of others) expect(ids.has(s.id), `${s.id} is weekly`).toBe(true);
				expect(others.map((s) => s.id)).not.toContain(second.id);
			}
		});
	});

	describe("the link to the seeded special", () => {
		type Props = Parameters<typeof BookBySlotPage>[0];
		const open = (special: string | string[]) => BookBySlotPage({ searchParams: Promise.resolve({ special }) } as unknown as Props);

		it("lands on the visitor's own demo's special, also after its title and date changed", async () => {
			const mine = await seededSpecial(studio);
			await expect(open("long-lie-down")).rejects.toThrow(`REDIRECT:/book/${mine.id}`);
			await prisma.classSession.update({
				where: { id: mine.id },
				data: { title: "Renamed", startsAt: new Date(NOW.getTime() + 30 * HOUR), endsAt: new Date(NOW.getTime() + 31 * HOUR) },
			});
			await expect(open("long-lie-down")).rejects.toThrow(`REDIRECT:/book/${mine.id}`);
			expect(await findSessionIdByTemplateSlug("long-lie-down")).not.toBe((await seededSpecial(other)).id);
		});

		it("is not found when unknown, repeated or removed, or in a demo without one", async () => {
			await expect(open("nope")).rejects.toThrow("NOT_FOUND");
			await expect(open(["long-lie-down", "long-lie-down"])).rejects.toThrow("NOT_FOUND");
			await expect(open("")).rejects.toThrow("NOT_FOUND");
			const mine = await seededSpecial(studio);
			await prisma.booking.deleteMany({ where: { classSessionId: mine.id } });
			await prisma.classSession.delete({ where: { id: mine.id } });
			await expect(open("long-lie-down")).rejects.toThrow("NOT_FOUND");
		});

		it("sends a signed-out visitor to sign-in with the link to come back to", async () => {
			auth.mockResolvedValue(null);
			const next = new URLSearchParams({ need: "owner", next: "/book?special=long-lie-down" });
			await expect(open("long-lie-down")).rejects.toThrow(`REDIRECT:/sign-in?${next}`);
		});
	});
});
