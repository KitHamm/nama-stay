import { render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { TimetableSession } from "@/lib/dal/studio";

const { listClassTypes, listUpcomingSessions, getSignedInUser } = vi.hoisted(() => ({
	listClassTypes: vi.fn(),
	listUpcomingSessions: vi.fn(),
	getSignedInUser: vi.fn(),
}));
vi.mock("next/server", () => ({ connection: async () => undefined }));
vi.mock("@/lib/dal/studio", () => ({ listClassTypes, listUpcomingSessions }));
vi.mock("@/lib/dal", () => ({ getSignedInUser }));

const { default: TimetablePage } = await import("@/app/timetable/page");
const { TimetableStatusRegion } = await import("@/app/timetable/_components/TimetableStatus");

const NOW = new Date("2026-12-19T12:00:00Z"); // Saturday 19 Dec, GMT

function make(slug: string, name: string, iso: string, over: Partial<TimetableSession> = {}): TimetableSession {
	const startsAt = new Date(iso);
	return {
		id: `${slug}-${iso}`,
		startsAt,
		endsAt: new Date(startsAt.getTime() + 40 * 60_000),
		capacity: 8,
		classType: { slug, name, durationMinutes: 40, ownerAttends: false },
		instructor: { slug: "ada", name: "Ada Paws" },
		slotSlug: `${slug}-slot`,
		bookedDogs: 0,
		...over,
	};
}

const special = (title: string, iso: string, over: Partial<TimetableSession> = {}, slug = "doga", name = "Doga") =>
	make(slug, name, iso, {
		id: `special-${title}`,
		slotSlug: null,
		bookedDogs: 5,
		special: { title, note: `Note for ${title}.`, templateSlug: null },
		...over,
	});

const WEEKLY = make("doga", "Doga", "2026-12-20T09:30:00Z");
const SOON = special("Soon One", "2026-12-21T15:00:00Z");
const LATER = special("Later One", "2027-01-03T15:00:00Z", {}, "puppy-flow", "Puppy Flow");

async function renderPage(params: Record<string, string> = {}) {
	const ui = await TimetablePage({ searchParams: Promise.resolve(params) } as unknown as Parameters<typeof TimetablePage>[0]);
	return render(<TimetableStatusRegion>{ui}</TimetableStatusRegion>);
}

const section = () => screen.getByRole("region", { name: "Special sessions" });
const noSection = () => expect(screen.queryByRole("region", { name: "Special sessions" })).not.toBeInTheDocument();
const titles = (within_: HTMLElement) =>
	within(within_)
		.getAllByRole("heading", { level: 3 })
		.map((h) => h.textContent);
const announced = () => screen.getByText(/^Showing /).textContent;

describe("the timetable's special sessions", () => {
	beforeEach(() => {
		vi.clearAllMocks();
		vi.useFakeTimers({ toFake: ["Date"] });
		vi.setSystemTime(NOW);
		getSignedInUser.mockResolvedValue({ id: "u", role: "OWNER", demoSessionId: "d" });
		listClassTypes.mockResolvedValue([
			{ slug: "puppy-flow", name: "Puppy Flow" },
			{ slug: "doga", name: "Doga" },
		]);
		listUpcomingSessions.mockResolvedValue([WEEKLY, SOON, LATER]);
	});
	afterEach(() => vi.useRealTimers());

	it("lists every upcoming special soonest first above the week, with date, class, note, badge, spots and Book", async () => {
		await renderPage();
		expect(titles(section())).toEqual(["Soon One", "Later One"]);
		const card = within(section()).getByRole("article", { name: "Later One, Sun 3 Jan at 15:00" });
		expect(card).toHaveTextContent("Sun 3 Jan, 15:00 – 15:40");
		expect(within(card).getByText("Puppy Flow")).toBeInTheDocument();
		expect(within(card).getByText("Note for Later One.")).toBeInTheDocument();
		expect(within(card).getByText("Special")).toBeInTheDocument();
		expect(within(card).getByText("3 spots left")).toBeInTheDocument();
		expect(within(card).getByRole("link", { name: /Book/ })).toHaveAttribute("href", "/book/special-Later%20One");
		const today = screen.getByRole("region", { name: /Today/ });
		expect(section().compareDocumentPosition(today) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
	});

	it("rules off the Special sessions heading like a day heading", async () => {
		await renderPage();
		const heading = screen.getByRole("heading", { level: 2, name: "Special sessions" });
		expect(heading).toHaveClass("border-b", "border-border", "pb-2");
	});

	it("lays the specials out in two columns from md, never three", async () => {
		await renderPage();
		const grid = within(section()).getAllByRole("article")[0].parentElement;
		expect(grid).toHaveClass("md:grid-cols-2");
		expect(grid?.className).not.toContain("grid-cols-3");
	});

	it("also puts a special in the next seven days on its day, marked Special, without its note", async () => {
		await renderPage();
		const day = screen.getByRole("region", { name: /Monday/ });
		const card = within(day).getByRole("article", { name: "Soon One, Mon 21 Dec at 15:00" });
		expect(within(card).getByText("Special")).toBeInTheDocument();
		expect(within(card).getByText("Doga")).toBeInTheDocument();
		expect(within(card).queryByText("Note for Soon One.")).not.toBeInTheDocument();
		// Later One is beyond the week: it is in the section only.
		expect(screen.getAllByRole("heading", { level: 3, name: "Later One" })).toHaveLength(1);
		expect(screen.getAllByRole("heading", { level: 3, name: "Soon One" })).toHaveLength(2);
	});

	it("marks no weekly session Special", async () => {
		listUpcomingSessions.mockResolvedValue([WEEKLY]);
		await renderPage();
		expect(screen.queryByText("Special")).not.toBeInTheDocument();
		noSection();
	});

	it("leaves a cancelled special out of the section, and shows it cancelled on its day", async () => {
		listUpcomingSessions.mockResolvedValue([WEEKLY, { ...SOON, cancelled: true }]);
		await renderPage();
		noSection();
		const card = screen.getByRole("article", { name: /^Soon One/ });
		expect(within(card).getByText("Cancelled")).toBeInTheDocument();
		expect(within(card).queryByRole("link")).not.toBeInTheDocument();
	});

	it("follows the class filter, and shows no section when the class has none", async () => {
		await renderPage({ class: "puppy-flow" });
		expect(titles(section())).toEqual(["Later One"]);
		expect(screen.queryByRole("heading", { name: "Soon One" })).not.toBeInTheDocument();
	});

	it("has no section when the chosen class has no special", async () => {
		listUpcomingSessions.mockResolvedValue([WEEKLY, LATER]);
		await renderPage({ class: "doga" });
		noSection();
		expect(announced()).toBe("Showing 1 session for Doga");
	});

	it("shows a matching special above the filter's empty message when the week is empty", async () => {
		listUpcomingSessions.mockResolvedValue([LATER]);
		await renderPage({ class: "puppy-flow" });
		const message = screen.getByText("No sessions to show");
		expect(section().compareDocumentPosition(message) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
		expect(announced()).toBe("Showing 0 sessions and 1 special session for Puppy Flow");
	});

	it("shows the section above the empty week too", async () => {
		listUpcomingSessions.mockResolvedValue([LATER]);
		await renderPage();
		expect(titles(section())).toEqual(["Later One"]);
		expect(screen.getByText("Nothing on in the next seven days")).toBeInTheDocument();
	});

	it.each<[TimetableSession[], Record<string, string>, string]>([
		[[WEEKLY], {}, "Showing 1 session"],
		[[WEEKLY, LATER], {}, "Showing 1 session and 1 special session"],
		[[WEEKLY, SOON, LATER], {}, "Showing 2 sessions and 2 special sessions"],
		[[WEEKLY, SOON], { class: "doga" }, "Showing 2 sessions and 1 special session for Doga"],
	])("announces the week's sessions and then the specials", async (sessions, params, expected) => {
		listUpcomingSessions.mockResolvedValue(sessions);
		await renderPage(params);
		expect(announced()).toBe(expected);
	});

	it("sends a signed-out visitor's Book through sign-in to the special by name, not by date", async () => {
		getSignedInUser.mockResolvedValue(null);
		listUpcomingSessions.mockResolvedValue([
			special("The Long Lie Down", "2027-01-03T15:00:00Z", {
				special: { title: "The Long Lie Down", note: null, templateSlug: "long-lie-down" },
			}),
		]);
		await renderPage();
		const next = new URLSearchParams({ need: "owner", next: "/book?special=long-lie-down" });
		expect(within(section()).getByRole("link", { name: /Book/ })).toHaveAttribute("href", `/sign-in?${next}`);
	});

	it("shows a title or note with HTML in it as text", async () => {
		listUpcomingSessions.mockResolvedValue([
			special("<b>Bold</b>", "2027-01-03T15:00:00Z", {
				special: { title: "<b>Bold</b>", note: "<img src=x onerror=alert(1)>", templateSlug: null },
			}),
		]);
		const { container } = await renderPage();
		expect(screen.getByRole("heading", { level: 3, name: "<b>Bold</b>" })).toBeInTheDocument();
		expect(screen.getByText("<img src=x onerror=alert(1)>")).toBeInTheDocument();
		expect(container.querySelector("b, img[src=x]")).toBeNull();
	});
});
