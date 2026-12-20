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

const { prisma } = await import("@/lib/prisma");
const { default: AdminTimetablePage } = await import("@/app/admin/page");
const { default: AdminClassesPage } = await import("@/app/admin/classes/page");
const { default: AdminSessionPage } = await import("@/app/admin/sessions/[id]/page");
const { resetDatabase } = await import("../../../utils/db");
const { NOW, makeStudio, sessionFor, bookDogs } = await import("../../../utils/studio");
type Studio = Awaited<ReturnType<typeof makeStudio>>;

async function timetable(params: Record<string, string | string[]> = {}) {
	const ui = await AdminTimetablePage({ searchParams: Promise.resolve(params) } as unknown as Parameters<typeof AdminTimetablePage>[0]);
	return renderToStaticMarkup(ui);
}
async function classes(params: Record<string, string> = {}) {
	const ui = await AdminClassesPage({ searchParams: Promise.resolve(params) } as unknown as Parameters<typeof AdminClassesPage>[0]);
	return renderToStaticMarkup(ui);
}
async function sessionPage(id: string) {
	const ui = await AdminSessionPage({ params: Promise.resolve({ id }) } as unknown as Parameters<typeof AdminSessionPage>[0]);
	return renderToStaticMarkup(ui);
}
const DISABLED_BUTTON = /<button[^>]*\sdisabled=""/;
const text = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");

describe("admin pages against the database", () => {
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

	describe("access", () => {
		const pages: [string, () => Promise<unknown>][] = [
			["/admin", () => timetable()],
			["/admin/classes", () => classes()],
			["/admin/sessions/[id]", () => sessionPage("anything")],
		];
		for (const [name, render] of pages) {
			it(`${name} redirects a signed-out visitor to sign-in`, async () => {
				auth.mockResolvedValue(null);
				await expect(render()).rejects.toThrow(/^REDIRECT:\/sign-in/);
			});
			it(`${name} redirects an owner to sign-in`, async () => {
				auth.mockResolvedValue(sessionFor(mine, "OWNER"));
				await expect(render()).rejects.toThrow(/^REDIRECT:\/sign-in/);
			});
			it(`${name} redirects an expired demo to sign-in`, async () => {
				auth.mockResolvedValue({ demoExpired: true });
				await expect(render()).rejects.toThrow(/^REDIRECT:\/sign-in/);
			});
		}
	});

	describe("the timetable", () => {
		// 3 June 2026 is a Wednesday: the week is Monday 1 June to Sunday 7 June.
		it("shows the current Monday-to-Sunday week with a heading per day", async () => {
			const html = await timetable();
			expect(text(html)).toContain("1 Jun to 7 Jun");
			for (const label of ["Mon 1 Jun", "Tue 2 Jun", "Wed 3 Jun", "Thu 4 Jun", "Fri 5 Jun", "Sat 6 Jun", "Sun 7 Jun"])
				expect(html).toContain(label);
		});

		it("shows each session with its time, class, booked/capacity and a link to its page", async () => {
			const session = await prisma.classSession.findFirstOrThrow({
				where: {
					demoSessionId: mine.demoSessionId,
					startsAt: { gte: new Date("2026-06-04T00:00:00Z"), lt: new Date("2026-06-05T00:00:00Z") },
				},
				include: { classType: true, _count: { select: { bookingDogs: true } } },
			});
			const html = await timetable();
			expect(html).toContain(`href="/admin/sessions/${session.id}"`);
			expect(text(html)).toContain(`${session._count.bookingDogs}/${session.capacity} booked`);
			expect(text(html)).toContain(session.classType.name);
		});

		it("counts a dog booked just now", async () => {
			const session = await prisma.classSession.findFirstOrThrow({
				where: {
					demoSessionId: mine.demoSessionId,
					startsAt: { gte: new Date("2026-06-04T00:00:00Z"), lt: new Date("2026-06-05T00:00:00Z") },
				},
				include: { _count: { select: { bookingDogs: true } } },
			});
			await bookDogs(mine, session.id, 1);
			expect(text(await timetable())).toContain(`${session._count.bookingDogs + 1}/${session.capacity} booked`);
		});

		it("marks started sessions as past and upcoming ones not", async () => {
			const html = await timetable();
			const past = await prisma.classSession.count({
				where: { demoSessionId: mine.demoSessionId, startsAt: { gte: new Date("2026-05-31T23:00:00Z"), lte: NOW } },
			});
			expect(past).toBeGreaterThan(0);
			expect(html.match(/>Past</g)?.length).toBe(past);
		});

		it("shows None on a day without sessions", async () => {
			const day = await prisma.classSession.findMany({
				where: {
					demoSessionId: mine.demoSessionId,
					startsAt: { gte: new Date("2026-06-02T23:00:00Z"), lt: new Date("2026-06-03T23:00:00Z") },
				},
			});
			await prisma.booking.deleteMany({ where: { classSessionId: { in: day.map((s) => s.id) } } });
			await prisma.classSession.deleteMany({ where: { id: { in: day.map((s) => s.id) } } });
			expect(await timetable()).toContain(">None<");
		});

		it("pages back to the seeded past week and forward to the last generated week, with no link beyond", async () => {
			const first = await timetable();
			expect(first).toContain("week=2026-05-25");
			expect(first).toContain("week=2026-06-08");
			const earliest = await timetable({ week: "2026-05-25" });
			expect(earliest).not.toContain("Previous week");
			expect(earliest).toContain("Next week");
			expect(text(earliest)).toContain("25 May to 31 May");
			const last = await timetable({ week: "2026-06-29" });
			expect(last).not.toContain("Next week");
			expect(last).toContain("Previous week");
			expect(text(last)).toContain("29 Jun to 5 Jul");
		});

		it("falls back to the current week for junk, a non-Monday, or a week outside the sessions", async () => {
			for (const week of ["junk", "2026-06-03", "2030-01-07", "2020-01-06", ["2026-06-08", "2026-06-15"]]) {
				expect(text(await timetable({ week }))).toContain("1 Jun to 7 Jun");
			}
		});

		it("shows only this demo's sessions", async () => {
			await prisma.classSession.deleteMany({ where: { demoSessionId: mine.demoSessionId, bookingDogs: { none: {} } } });
			const html = await timetable();
			const theirs = await prisma.classSession.findMany({ where: { demoSessionId: other.demoSessionId }, select: { id: true } });
			for (const { id } of theirs) expect(html).not.toContain(id);
		});

		it("shows an empty state and no week links for a demo with no sessions", async () => {
			await prisma.booking.deleteMany({ where: { demoSessionId: mine.demoSessionId } });
			await prisma.classSession.deleteMany({ where: { demoSessionId: mine.demoSessionId } });
			const html = await timetable();
			expect(html).toContain("No sessions this week");
			expect(html).not.toContain("Previous week");
			expect(html).not.toContain("Next week");
		});

		it("shows archived slots' kept sessions", async () => {
			const slot = await prisma.weeklySlot.findFirstOrThrow({ where: { demoSessionId: mine.demoSessionId, weekday: "THURSDAY" } });
			await prisma.weeklySlot.update({ where: { id: slot.id }, data: { archivedAt: new Date() } });
			const session = await prisma.classSession.findFirstOrThrow({
				where: { weeklySlotId: slot.id, startsAt: { gt: NOW } },
				orderBy: { startsAt: "asc" },
			});
			expect(await timetable({ week: "2026-06-01" })).toContain(session.id);
		});
	});

	describe("a session page", () => {
		async function pastSession() {
			return prisma.classSession.findFirstOrThrow({
				where: { demoSessionId: mine.demoSessionId, startsAt: { lte: NOW } },
				include: { classType: true, instructor: true },
			});
		}

		it("shows the details, the counts and the booked dogs with their attendance for a past seeded session", async () => {
			const session = await pastSession();
			const html = await sessionPage(session.id);
			const rows = await prisma.bookingDog.findMany({ where: { classSessionId: session.id }, include: { dog: true } });
			expect(rows.length).toBeGreaterThan(0);
			const page = text(html);
			expect(page).toContain(session.classType.name);
			expect(page).toContain(session.instructor.name);
			expect(page).toMatch(/Capacity\s*\S*\s*\d+|\d+\s*Capacity/);
			for (const row of rows) {
				expect(page).toContain(row.dog.name);
				expect(page).toContain(row.dog.breed);
				expect(page).toContain(row.dog.ownerName!);
			}
			const present = rows.filter((r) => r.attendance === "PRESENT").length;
			expect(html.match(/aria-pressed="true"/g)?.length).toBe(rows.filter((r) => r.attendance).length);
			expect(html).toContain(`>${present}</dd>`);
			expect(html).toContain(`>${rows.length}</dd>`);
			expect(html).toContain(`>${session.capacity}</dd>`);
			expect(html).not.toMatch(DISABLED_BUTTON);
			expect(html).not.toContain("Attendance opens when the session starts");
		});

		it("disables the buttons and shows the hint before the session starts", async () => {
			const future = await prisma.classSession.findFirstOrThrow({
				where: { demoSessionId: mine.demoSessionId, startsAt: { gt: NOW }, bookingDogs: { some: {} } },
			});
			const html = await sessionPage(future.id);
			expect(html).toContain("Attendance opens when the session starts");
			expect(html.match(new RegExp(DISABLED_BUTTON, "g"))?.length).toBeGreaterThan(0);
			expect(html).not.toContain('aria-pressed="true"');
		});

		it("shows None for empty notes, and the dog's notes when there are some", async () => {
			const session = await pastSession();
			const [first, second] = await prisma.bookingDog.findMany({ where: { classSessionId: session.id }, include: { dog: true } });
			await prisma.dog.update({ where: { id: first.dogId }, data: { notes: "Nervous of vacuum cleaners" } });
			await prisma.dog.update({ where: { id: second.dogId }, data: { notes: null } });
			const html = await sessionPage(session.id);
			expect(text(html)).toContain("Nervous of vacuum cleaners");
			expect(html).toContain(">None<");
		});

		it("shows the owner login's name for the owner's own dog", async () => {
			const owner = await prisma.user.findUniqueOrThrow({ where: { id: mine.ownerId } });
			const dog = await prisma.dog.findFirstOrThrow({ where: { ownerUserId: mine.ownerId } });
			const future = await prisma.classSession
				.findFirstOrThrow({ where: { demoSessionId: mine.demoSessionId, startsAt: { gt: NOW }, bookingDogs: { none: {} } } })
				.catch(() => prisma.classSession.findFirstOrThrow({ where: { demoSessionId: mine.demoSessionId, startsAt: { gt: NOW } } }));
			await prisma.booking.deleteMany({ where: { classSessionId: future.id } });
			const booking = await prisma.booking.create({
				data: { demoSessionId: mine.demoSessionId, classSessionId: future.id, ownerUserId: mine.ownerId },
			});
			await prisma.bookingDog.create({
				data: { demoSessionId: mine.demoSessionId, bookingId: booking.id, classSessionId: future.id, dogId: dog.id },
			});
			const page = text(await sessionPage(future.id));
			expect(page).toContain(owner.name);
			expect(page).toContain(dog.name);
		});

		it("shows the no-attendees empty state with the buttons absent", async () => {
			const future = await prisma.classSession.findFirstOrThrow({
				where: { demoSessionId: mine.demoSessionId, startsAt: { gt: NOW } },
			});
			await prisma.booking.deleteMany({ where: { classSessionId: future.id } });
			const html = await sessionPage(future.id);
			expect(text(html)).toContain("No attendees");
			expect(text(html)).toContain("Nobody has booked this session.");
			expect(html).not.toContain("<button");
		});

		it("is a 404 for a made-up id and for another demo's session", async () => {
			const theirs = await prisma.classSession.findFirstOrThrow({ where: { demoSessionId: other.demoSessionId } });
			await expect(sessionPage("made-up-id")).rejects.toThrow("NOT_FOUND");
			await expect(sessionPage(theirs.id)).rejects.toThrow("NOT_FOUND");
			await expect(sessionPage("x".repeat(80))).rejects.toThrow("NOT_FOUND");
		});

		it("links back to the week containing the session", async () => {
			const session = await pastSession();
			expect(await sessionPage(session.id)).toMatch(/href="\/admin\?week=\d{4}-\d{2}-\d{2}"/);
		});
	});

	describe("classes and schedule", () => {
		it("lists the live class types and the live weekly slots in order", async () => {
			const html = await classes();
			const page = text(html);
			for (const name of ["Puppy Flow", "Doga"]) expect(page).toContain(name);
			expect(page).toContain("Class types");
			expect(page).toContain("Weekly schedule");
			expect(page).toContain("Monday");
			expect(page).toContain("09:30");
		});

		it("hides archived class types and slots", async () => {
			const type = await prisma.classType.findFirstOrThrow({ where: { demoSessionId: mine.demoSessionId, slug: "doga" } });
			await prisma.weeklySlot.updateMany({ where: { classTypeId: type.id }, data: { archivedAt: new Date() } });
			await prisma.classType.update({ where: { id: type.id }, data: { archivedAt: new Date() } });
			const html = await classes();
			expect(html).not.toContain(`value="${type.id}"`);
			expect(text(html)).not.toContain(type.name);
		});

		it("never shows another demo's class types", async () => {
			await prisma.classType.updateMany({
				where: { demoSessionId: other.demoSessionId, slug: "puppy-flow" },
				data: { name: "Other Studio Class" },
			});
			expect(text(await classes())).not.toContain("Other Studio Class");
		});

		it("shows the schedule tab when asked", async () => {
			expect(text(await classes({ tab: "schedule" }))).toContain("Weekly schedule");
		});
	});
});
