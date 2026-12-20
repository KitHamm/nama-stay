import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { getSignedInUser } = vi.hoisted(() => ({ getSignedInUser: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/dal", () => ({ getSignedInUser }));

const { prisma } = await import("@/lib/prisma");
const { default: ClassesPage } = await import("@/app/classes/page");
const { listUpcomingSessions } = await import("@/lib/dal/studio");
const { resetDatabase } = await import("../../../utils/db");
const { NOW, makeStudio } = await import("../../../utils/studio");
type Studio = Awaited<ReturnType<typeof makeStudio>>;

const html = async () => renderToStaticMarkup(await ClassesPage());

describe("the public Classes page for a demo with an edited studio", () => {
	let mine: Studio;

	beforeEach(async () => {
		vi.clearAllMocks();
		await resetDatabase();
		vi.useFakeTimers({ toFake: ["Date"] });
		vi.setSystemTime(NOW);
		mine = await makeStudio("ip-1");
		getSignedInUser.mockResolvedValue({ id: mine.ownerId, role: "OWNER", demoSessionId: mine.demoSessionId });
	});
	afterEach(() => vi.useRealTimers());

	const addType = (over: Record<string, unknown> = {}) =>
		prisma.classType.create({
			data: {
				demoSessionId: mine.demoSessionId,
				slug: "new-one",
				name: "Brand New Class",
				blurb: "Fresh.",
				whoFor: "Everyone",
				ownerNote: "",
				ownerAttends: false,
				durationMinutes: 45,
				capacity: 6,
				imagePath: "/images/classes/senior-dog-gentle-stretch.webp",
				imageAlt: "A dog stretching on a yoga mat",
				position: 99,
				...over,
			},
		});

	it("shows a new class type with its placeholder image", async () => {
		await addType();
		const page = await html();
		expect(page).toContain("Brand New Class");
		expect(page).toContain("A dog stretching on a yoga mat");
	});

	it("hides the For row for an empty who-for and keeps it when set", async () => {
		await addType({ slug: "no-for", name: "No For Class", whoFor: "" });
		const withFor = (page: string) => (page.match(/>For</g) ?? []).length;
		const before = withFor(await html());
		await prisma.classType.update({
			where: { demoSessionId_slug: { demoSessionId: mine.demoSessionId, slug: "no-for" } },
			data: { whoFor: "Brave pups" },
		});
		expect(withFor(await html())).toBe(before + 1);
	});

	it("hides an archived class type but keeps its sessions on the timetable", async () => {
		const type = await prisma.classType.findUniqueOrThrow({
			where: { demoSessionId_slug: { demoSessionId: mine.demoSessionId, slug: "doga" } },
		});
		await prisma.classType.update({ where: { id: type.id }, data: { archivedAt: new Date() } });
		expect(await html()).not.toContain(type.name);
		const sessions = await listUpcomingSessions(NOW);
		expect(sessions.some((s) => s.classType.slug === "doga")).toBe(true);
	});

	it("shows the template, not the demo's edits, to a signed-out visitor", async () => {
		await addType();
		getSignedInUser.mockResolvedValue(null);
		expect(await html()).not.toContain("Brand New Class");
	});
});
