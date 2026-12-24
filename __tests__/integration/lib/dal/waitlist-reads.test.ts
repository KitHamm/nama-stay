import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { auth } = vi.hoisted(() => ({ auth: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/auth", () => ({ auth }));
vi.mock("next-auth", () => ({ CredentialsSignin: class CredentialsSignin extends Error {} }));
vi.mock("next/server", () => ({ connection: async () => undefined }));
vi.mock("next/navigation", () => ({
	redirect: (to: string) => {
		throw new Error(`REDIRECT:${to}`);
	},
	notFound: () => {
		throw new Error("NOT_FOUND");
	},
	usePathname: () => "/admin",
	useSearchParams: () => new URLSearchParams(),
	useRouter: () => ({ replace: vi.fn(), push: vi.fn(), refresh: vi.fn() }),
}));

const { findBookingSession, listAlternativeSessions, listBookingDogOptions, listOwnerWaitlist } = await import("@/lib/dal/bookings");
const { listUpcomingSessions } = await import("@/lib/dal/studio");
const { default: AdminSessionPage } = await import("@/app/admin/sessions/[id]/page");
const { resetDatabase } = await import("../../../utils/db");
const { NOW, bookDogs, sessionFor } = await import("../../../utils/studio");
const { addEntry, addOwnerDog, at, makeFullSession, makeSession, makeWaitlistStudio } = await import("../../../utils/waitlist");
type Studio = Awaited<ReturnType<typeof makeWaitlistStudio>>;

const timetableSession = async (id: string) => (await listUpcomingSessions(NOW)).find((s) => s.id === id)!;

async function adminPage(id: string) {
	const ui = await AdminSessionPage({ params: Promise.resolve({ id }) } as unknown as Parameters<typeof AdminSessionPage>[0]);
	const root = document(renderToStaticMarkup(ui));
	return root;
}
const document = (html: string) => ({ html, text: html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ") });
/** The text of each body row of the table with this caption. */
function rows(html: string, caption: string): string[] {
	const table = html.split("<table").find((part) => new RegExp(`<caption[^>]*>${caption}</caption>`).test(part));
	const body = table?.split("<tbody")[1]?.split("</tbody>")[0] ?? "";
	return body
		.split("<tr")
		.slice(1)
		.map((row) =>
			row
				.replace(/^[^>]*>/, "")
				.replace(/<[^>]+>/g, " ")
				.replace(/\s+/g, " ")
				.trim(),
		);
}
/** The value of one of the header figures. */
const figure = (html: string, label: string) => new RegExp(`>${label}</dt><dd[^>]*>(\\d+)</dd>`).exec(html)?.[1];

describe("waitlist reads", () => {
	let studio: Studio;
	let other: Studio;

	beforeEach(async () => {
		vi.clearAllMocks();
		await resetDatabase();
		vi.useFakeTimers({ toFake: ["Date"] });
		vi.setSystemTime(NOW);
		studio = await makeWaitlistStudio("ip-1");
		other = await makeWaitlistStudio("ip-2");
		auth.mockResolvedValue(sessionFor(studio, "OWNER"));
	});
	afterEach(() => vi.useRealTimers());

	describe("held spots count as taken", () => {
		it("on the booking page, the timetable and the other sessions of the class", async () => {
			const session = await makeSession(studio, { capacity: 1 });
			await addEntry(studio, session.id, studio.biscuit, { until: at(2) });

			expect((await findBookingSession(session.id))?.spotsLeft).toBe(0);
			const card = await timetableSession(session.id);
			expect(card.capacity - card.bookedDogs).toBe(0);
			const alternatives = await listAlternativeSessions({ id: "not-this-one", classTypeId: session.classTypeId }, NOW);
			expect(alternatives.map((s) => s.id)).not.toContain(session.id);
		});

		it("but a waiting dog takes no spot", async () => {
			const session = await makeSession(studio, { capacity: 1 });
			await addEntry(studio, session.id, studio.biscuit);
			expect((await findBookingSession(session.id))?.spotsLeft).toBe(1);
			expect((await timetableSession(session.id)).bookedDogs).toBe(0);
		});

		it("still counts a lapsed hold until something ends it", async () => {
			const session = await makeSession(studio, { capacity: 1 });
			await addEntry(studio, session.id, studio.biscuit, { until: at(-1) });
			expect((await findBookingSession(session.id))?.spotsLeft).toBe(0);
		});
	});

	describe("the owner's place", () => {
		it("is held over waiting on the timetable, and on each dog on the booking page", async () => {
			const session = await makeSession(studio, { capacity: 1 });
			await addEntry(studio, session.id, studio.biscuit, { until: at(2) });
			await addEntry(studio, session.id, studio.juniper);

			expect((await timetableSession(session.id)).ownerPlace).toBe("held");
			expect((await listBookingDogOptions(session.id, NOW)).map((dog) => dog.place)).toEqual([
				{ kind: "held", until: at(2) },
				{ kind: "waiting" },
			]);
		});

		it("is waiting when a dog only waits, and none once a hold has lapsed", async () => {
			const waiting = await makeFullSession(studio);
			const lapsed = await makeSession(studio, { capacity: 1 });
			await addEntry(studio, waiting.id, studio.biscuit);
			await addEntry(studio, lapsed.id, studio.biscuit, { until: NOW });

			expect((await timetableSession(waiting.id)).ownerPlace).toBe("waiting");
			expect((await timetableSession(lapsed.id)).ownerPlace).toBeUndefined();
			expect((await listBookingDogOptions(lapsed.id, NOW))[0].place).toBeUndefined();
		});

		it("is not shown to the admin or another demo", async () => {
			const session = await makeSession(studio, { capacity: 1 });
			await addEntry(studio, session.id, studio.biscuit, { until: at(2) });

			auth.mockResolvedValue(sessionFor(studio, "ADMIN"));
			expect((await timetableSession(session.id)).ownerPlace).toBeUndefined();
			auth.mockResolvedValue(sessionFor(other, "OWNER"));
			expect((await listUpcomingSessions(NOW)).every((s) => s.ownerPlace === undefined)).toBe(true);
			expect(await listOwnerWaitlist(NOW)).toEqual([]);
		});
	});

	describe("listOwnerWaitlist", () => {
		it("rejects a missing session", async () => {
			auth.mockResolvedValue(null);
			await expect(listOwnerWaitlist(NOW)).rejects.toThrow();
		});

		it("lists upcoming places soonest first, numbering only the dogs waiting in line", async () => {
			const later = await makeSession(studio, { capacity: 1, startsInHours: 72 });
			const sooner = await makeSession(studio, { capacity: 1, startsInHours: 24 });
			const third = await addOwnerDog(studio, "Pickle");
			await addEntry(studio, sooner.id, third.id, { until: at(2), joinedAt: at(-3) });
			await addEntry(studio, sooner.id, studio.biscuit, { joinedAt: at(-2) });
			await addEntry(studio, sooner.id, studio.juniper, { joinedAt: at(-1) });
			await addEntry(studio, later.id, studio.juniper, { joinedAt: at(-5) });

			const list = await listOwnerWaitlist(NOW);

			expect(list.map((e) => [e.sessionId, e.dog.name, e.place])).toEqual([
				[sooner.id, "Pickle", { kind: "held", until: at(2) }],
				[sooner.id, "Biscuit", { kind: "waiting", number: 1 }],
				[sooner.id, "Juniper", { kind: "waiting", number: 2 }],
				[later.id, "Juniper", { kind: "waiting", number: 1 }],
			]);
		});

		it("leaves out lapsed holds and started sessions", async () => {
			const started = await makeFullSession(studio, { startsInHours: 0 });
			const lapsed = await makeSession(studio, { capacity: 1 });
			await addEntry(studio, started.id, studio.biscuit);
			await addEntry(studio, lapsed.id, studio.biscuit, { until: NOW });
			expect(await listOwnerWaitlist(NOW)).toEqual([]);
		});
	});

	describe("the admin session page", () => {
		beforeEach(() => auth.mockResolvedValue(sessionFor(studio, "ADMIN")));

		it("shows the waitlist read-only with place, owner, dog and status, and the Held count", async () => {
			const session = await makeSession(studio, { capacity: 2 });
			await bookDogs(studio, session.id, 1);
			await addEntry(studio, session.id, studio.biscuit, { joinedAt: at(-2) });
			await addEntry(studio, session.id, studio.juniper, { until: at(2), joinedAt: at(-1) });

			const page = await adminPage(session.id);

			expect(figure(page.html, "Capacity")).toBe("2");
			expect(figure(page.html, "Booked")).toBe("1");
			expect(figure(page.html, "Held")).toBe("1");
			const waitlist = rows(page.html, "Waitlist");
			expect(waitlist).toHaveLength(2);
			expect(waitlist.find((row) => row.includes("Biscuit"))).toMatch(/^1 .*Waiting$/);
			expect(waitlist.find((row) => row.includes("Juniper"))).toMatch(/Not in line .*Held until 15:00$/);
			expect(page.html.split("<table").at(-1)).not.toContain("<button");
		});

		it("shows each status as a badge, warning for a held spot and muted for a place in line, under two visible captions", async () => {
			const session = await makeSession(studio, { capacity: 2 });
			await bookDogs(studio, session.id, 1);
			await addEntry(studio, session.id, studio.biscuit, { joinedAt: at(-2) });
			await addEntry(studio, session.id, studio.juniper, { until: at(2), joinedAt: at(-1) });

			const { html } = await adminPage(session.id);

			expect(html).toMatch(/<span class="[^"]*\bbg-surface-sunken\b[^"]*">Waiting<\/span>/);
			expect(html).toMatch(/<span class="[^"]*\bbg-warning-soft\b[^"]*">Held until 15:00<\/span>/);
			for (const caption of ["Attendees", "Waitlist"]) {
				const tag = new RegExp(`<caption[^>]*>${caption}</caption>`).exec(html)?.[0];
				expect(tag).toBeDefined();
				expect(tag).not.toContain("sr-only");
			}
		});

		it("gives each attendee row a Cancel booking button while the session is upcoming", async () => {
			const session = await makeSession(studio, { capacity: 3 });
			await bookDogs(studio, session.id, 2);
			const page = await adminPage(session.id);
			expect(page.html.match(/Cancel booking<span/g)).not.toBeNull();
			expect(rows(page.html, "Attendees").filter((row) => row.includes("Cancel booking"))).toHaveLength(2);
		});

		it("shows the waitlist with no attendees, and no Waitlist table when nobody is on it", async () => {
			const session = await makeSession(studio, { capacity: 1 });
			expect((await adminPage(session.id)).text).not.toContain("Waitlist");
			await addEntry(studio, session.id, studio.biscuit, { until: at(2) });
			const page = await adminPage(session.id);
			expect(page.text).toContain("No attendees");
			expect(rows(page.html, "Waitlist")).toHaveLength(1);
		});

		it("shows no waitlist, Held figure or cancel button once the session has started", async () => {
			const session = await makeFullSession(studio, { startsInHours: 0 });
			await addEntry(studio, session.id, studio.biscuit);
			const page = await adminPage(session.id);
			expect(figure(page.html, "Held")).toBeUndefined();
			expect(page.text).not.toContain("Waitlist");
			expect(page.text).not.toContain("Cancel booking");
		});

		it("is not found for another demo's session", async () => {
			const theirs = await makeFullSession(other);
			await expect(adminPage(theirs.id)).rejects.toThrow("NOT_FOUND");
		});
	});
});
