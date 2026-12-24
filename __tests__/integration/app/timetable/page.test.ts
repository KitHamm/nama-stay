import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { getSignedInUser } = vi.hoisted(() => ({ getSignedInUser: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("next/server", () => ({ connection: async () => undefined }));
vi.mock("@/lib/dal", () => ({ getSignedInUser }));

const { prisma } = await import("@/lib/prisma");
const { createDemoSession } = await import("@/lib/demo/create-demo-session");
const { default: TimetablePage } = await import("@/app/timetable/page");
const { resetDatabase } = await import("../../../utils/db");

const NOW = new Date("2026-06-03T12:00:00Z");

async function create(ipHash: string) {
	const result = await createDemoSession(ipHash, NOW);
	if (result.status !== "created") throw new Error("expected created");
	return result.demoSessionId;
}

/** The page's HTML for the current mocked visitor. */
async function pageHtml(params: Record<string, string> = {}) {
	const ui = await TimetablePage({ searchParams: Promise.resolve(params) } as unknown as Parameters<typeof TimetablePage>[0]);
	return renderToStaticMarkup(ui);
}

const cardLabels = (html: string) => [...html.matchAll(/<article aria-label="([^"]*)"/g)].map((m) => m[1]);
const asOwner = (demoSessionId: string) => getSignedInUser.mockResolvedValue({ id: "u", role: "OWNER", demoSessionId });

describe("timetable page against the database", () => {
	beforeEach(async () => {
		vi.clearAllMocks();
		await resetDatabase();
		vi.useFakeTimers({ toFake: ["Date"] });
		vi.setSystemTime(NOW);
	});
	afterEach(() => vi.useRealTimers());

	it("shows the signed-out template with the fill plan's spots without reading the database", async () => {
		getSignedInUser.mockResolvedValue(null);
		const sessions = vi.spyOn(prisma.classSession, "findMany");
		const types = vi.spyOn(prisma.classType, "findMany");
		const html = await pageHtml();
		expect(cardLabels(html).length).toBeGreaterThan(0);
		expect(html).toMatch(/Only \d left/);
		expect(html).toContain(">Full<");
		expect(sessions).not.toHaveBeenCalled();
		expect(types).not.toHaveBeenCalled();
	});

	it("shows a signed-in visitor their own demo's sessions", async () => {
		const a = await create("ip-1");
		asOwner(a);
		const inWeek = await prisma.classSession.count({
			where: { demoSessionId: a, startsAt: { gt: NOW, lt: new Date(NOW.getTime() + 8 * 24 * 3_600_000) } },
		});
		const shown = cardLabels(await pageHtml()).length;
		expect(shown).toBeGreaterThan(0);
		expect(shown).toBeLessThanOrEqual(inWeek);
	});

	it("changes the spots shown for that demo only when a capacity changes", async () => {
		const a = await create("ip-1");
		const b = await create("ip-2");
		await prisma.booking.deleteMany({ where: { demoSessionId: a } });
		await prisma.classSession.updateMany({ where: { demoSessionId: a }, data: { capacity: 1 } });

		asOwner(a);
		const forA = await pageHtml();
		expect(cardLabels(forA).length).toBeGreaterThan(0);
		expect(forA.match(/Only 1 left/g)).toHaveLength(cardLabels(forA).length);

		// The fill plan itself leaves some sessions on 1 spot (Thu Puppy Flow), so other demos show fewer than every card.
		asOwner(b);
		const forB = await pageHtml();
		expect(forB.match(/Only 1 left/g)?.length ?? 0).toBeLessThan(cardLabels(forB).length);

		getSignedInUser.mockResolvedValue(null);
		const signedOut = await pageHtml();
		expect(signedOut.match(/Only 1 left/g)?.length ?? 0).toBeLessThan(cardLabels(signedOut).length);
	});

	it("shows Full with the sunken style when a demo's capacity is 0", async () => {
		const a = await create("ip-1");
		await prisma.booking.deleteMany({ where: { demoSessionId: a } });
		await prisma.classSession.updateMany({ where: { demoSessionId: a }, data: { capacity: 0 } });
		asOwner(a);
		const html = await pageHtml();
		const count = cardLabels(html).length;
		expect(count).toBeGreaterThan(0);
		// Each full card has the Full badge and a Join waitlist link.
		expect(html.match(/>Full</g)).toHaveLength(count);
		expect(html.match(/>Join waitlist</g)).toHaveLength(count);
		expect(html.match(/<article [^>]*bg-surface-sunken/g)).toHaveLength(count);
	});

	it("links Book to the session's own id for a signed-in owner and to sign-in with the slot for a visitor", async () => {
		const a = await create("ip-1");
		asOwner(a);
		const own = await prisma.classSession.findMany({ where: { demoSessionId: a }, select: { id: true } });
		const hrefs = [...(await pageHtml()).matchAll(/<a [^>]*href="(\/book\/[^"]*)"/g)].map((m) => m[1]);
		expect(hrefs.length).toBeGreaterThan(0);
		for (const href of hrefs) expect(own.map((s) => s.id)).toContain(href.replace("/book/", ""));

		getSignedInUser.mockResolvedValue(null);
		const out = await pageHtml();
		expect(out).not.toMatch(/href="\/book\/[^"]/);
		expect(out).toMatch(/href="\/sign-in\?need=owner&amp;next=%2Fbook%3Fslot%3D[a-z-]+%26at%3D[^"]+"/);
	});

	it("shows more spots on the timetable once a booking is removed", async () => {
		const a = await create("ip-1");
		asOwner(a);
		const session = await prisma.classSession.findFirstOrThrow({
			where: { demoSessionId: a, weeklySlot: { slug: "thu-puppy" }, startsAt: { gt: NOW } },
			orderBy: { startsAt: "asc" },
		});
		const before = await pageHtml();
		expect(before).toContain("Only 1 left");
		const regular = await prisma.bookingDog.findFirstOrThrow({ where: { classSessionId: session.id } });
		await prisma.booking.delete({ where: { id: regular.bookingId } });
		const after = await pageHtml();
		expect(after.match(/Only 2 left/g)?.length ?? 0).toBeGreaterThan(before.match(/Only 2 left/g)?.length ?? 0);
	});

	it("filters on the visitor's own class types and ignores an unknown slug", async () => {
		const a = await create("ip-1");
		asOwner(a);
		const className = (label: string) => label.split(",")[0];
		const filtered = cardLabels(await pageHtml({ class: "doga" })).map(className);
		expect(filtered.length).toBeGreaterThan(0);
		expect(new Set(filtered)).toEqual(new Set(["Doga"]));
		const unknown = cardLabels(await pageHtml({ class: "not-a-class" })).map(className);
		expect(new Set(unknown).size).toBeGreaterThan(1);
	});

	it("shows the empty week state when the demo has no sessions", async () => {
		const a = await create("ip-1");
		await prisma.booking.deleteMany({ where: { demoSessionId: a } });
		await prisma.classSession.deleteMany({ where: { demoSessionId: a } });
		asOwner(a);
		expect(await pageHtml()).toContain("Nothing on in the next seven days");
	});
});
