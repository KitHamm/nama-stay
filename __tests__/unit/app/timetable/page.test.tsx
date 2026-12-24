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

const { default: TimetablePage, metadata } = await import("@/app/timetable/page");
const { TimetableStatusRegion } = await import("@/app/timetable/_components/TimetableStatus");

const NOW = new Date("2026-12-19T12:00:00Z"); // Saturday 19 Dec, GMT

function make(slug: string, name: string, iso: string, bookedDogs = 0): TimetableSession {
	const startsAt = new Date(iso);
	return {
		id: `${slug}-${iso}`,
		startsAt,
		endsAt: new Date(startsAt.getTime() + 40 * 60_000),
		capacity: 8,
		classType: { slug, name, durationMinutes: 40, ownerAttends: false },
		instructor: { slug: "ada", name: "Ada Paws" },
		slotSlug: `${slug}-slot`,
		bookedDogs,
	};
}

const SESSIONS = [
	make("puppy-flow", "Puppy Flow", "2026-12-19T15:00:00Z"),
	make("doga", "Doga", "2026-12-20T09:30:00Z"),
	make("puppy-flow", "Puppy Flow", "2026-12-21T09:30:00Z"),
];

async function renderPage(params: Record<string, string | string[] | undefined> = {}) {
	const ui = await TimetablePage({ searchParams: Promise.resolve(params) } as unknown as Parameters<typeof TimetablePage>[0]);
	// The summary is announced by the layout's live region, so render the page inside it as the layout does.
	return render(<TimetableStatusRegion>{ui}</TimetableStatusRegion>);
}

describe("TimetablePage", () => {
	beforeEach(() => {
		vi.clearAllMocks();
		vi.useFakeTimers({ toFake: ["Date"] });
		vi.setSystemTime(NOW);
		getSignedInUser.mockResolvedValue(null);
		listClassTypes.mockResolvedValue([
			{ slug: "puppy-flow", name: "Puppy Flow" },
			{ slug: "doga", name: "Doga" },
		]);
		listUpcomingSessions.mockResolvedValue(SESSIONS);
	});
	afterEach(() => vi.useRealTimers());

	it("groups sessions by day with a heading and date for each of the seven days", async () => {
		await renderPage();
		const headings = screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent?.replace(/\s+/g, " ").trim());
		expect(headings).toEqual([
			"Today 19 Dec",
			"Tomorrow 20 Dec",
			"Monday 21 Dec",
			"Tuesday 22 Dec",
			"Wednesday 23 Dec",
			"Thursday 24 Dec",
			"Friday 25 Dec",
		]);
		expect(screen.getAllByRole("article")).toHaveLength(3);
		expect(screen.getAllByText("No sessions.")).toHaveLength(4);
	});

	it("puts each session in its day's section", async () => {
		await renderPage();
		const tomorrow = screen.getByRole("region", { name: /Tomorrow/ });
		expect(within(tomorrow).getByRole("article", { name: "Doga, Sun 20 Dec at 09:30" })).toBeInTheDocument();
		expect(within(tomorrow).getAllByRole("article")).toHaveLength(1);
	});

	it("shows only the chosen class", async () => {
		await renderPage({ class: "doga" });
		const cards = screen.getAllByRole("article");
		expect(cards).toHaveLength(1);
		expect(cards[0]).toHaveAccessibleName(/^Doga,/);
	});

	it("shows every class for an unknown slug, with no error", async () => {
		await renderPage({ class: "nope" });
		expect(screen.getAllByRole("article")).toHaveLength(3);
		expect(screen.queryByText("No sessions to show")).not.toBeInTheDocument();
	});

	it("shows every class for a repeated class param", async () => {
		await renderPage({ class: ["doga", "puppy-flow"] });
		expect(screen.getAllByRole("article")).toHaveLength(3);
	});

	it("shows the filter empty state with a Show all classes button when nothing matches", async () => {
		listUpcomingSessions.mockResolvedValue([make("puppy-flow", "Puppy Flow", "2026-12-20T09:30:00Z")]);
		await renderPage({ class: "doga" });
		expect(screen.getByText("No sessions to show")).toBeInTheDocument();
		expect(screen.getByText("Nothing matches this filter in the next seven days. Try another class.")).toBeInTheDocument();
		expect(screen.getByRole("link", { name: "Show all classes" })).toHaveAttribute("href", "/timetable");
		expect(screen.queryByRole("article")).not.toBeInTheDocument();
	});

	it("shows the empty-week state without filter wording or a button", async () => {
		listUpcomingSessions.mockResolvedValue([]);
		await renderPage();
		expect(screen.getByText("Nothing on in the next seven days")).toBeInTheDocument();
		expect(screen.queryByText(/Nothing matches this filter/)).not.toBeInTheDocument();
		expect(screen.queryByRole("link", { name: "Show all classes" })).not.toBeInTheDocument();
		expect(screen.queryByText("No sessions to show")).not.toBeInTheDocument();
	});

	it("shows the empty-week state, not the filter one, when the filter is unknown and the week is empty", async () => {
		listUpcomingSessions.mockResolvedValue([]);
		await renderPage({ class: "nope" });
		expect(screen.getByText("Nothing on in the next seven days")).toBeInTheDocument();
	});

	it("drops sessions that have already started and those beyond day seven", async () => {
		listUpcomingSessions.mockResolvedValue([
			make("doga", "Doga", "2026-12-19T09:00:00Z"),
			make("doga", "Doga", "2026-12-26T09:00:00Z"),
		]);
		await renderPage();
		expect(screen.getByText("Nothing on in the next seven days")).toBeInTheDocument();
	});

	it("shows each session at full capacity until bookings exist", async () => {
		await renderPage();
		expect(screen.getAllByText("8 spots left")).toHaveLength(3);
	});

	it("has no h1 of its own", async () => {
		await renderPage();
		expect(screen.queryByRole("heading", { level: 1 })).not.toBeInTheDocument();
	});

	it("shows the spots left from each session's booked dogs, with Only N left and Full badges", async () => {
		listUpcomingSessions.mockResolvedValue([
			make("puppy-flow", "Puppy Flow", "2026-12-19T15:00:00Z", 3),
			make("doga", "Doga", "2026-12-20T09:30:00Z", 7),
			make("puppy-flow", "Puppy Flow", "2026-12-21T09:30:00Z", 8),
		]);
		await renderPage();
		expect(screen.getByText("5 spots left")).toBeInTheDocument();
		expect(screen.getByText("Only 1 left")).toBeInTheDocument();
		expect(screen.getAllByText("Full").length).toBeGreaterThan(0);
	});

	it("links Book to the session by id when signed in", async () => {
		getSignedInUser.mockResolvedValue({ id: "u", role: "OWNER", demoSessionId: "d" });
		await renderPage({ class: "doga" });
		const link = screen.getByRole("link", { name: /^Book/ });
		expect(link).toHaveAttribute("href", `/book/${encodeURIComponent("doga-2026-12-20T09:30:00Z")}`);
		expect(link).toHaveAccessibleName(/^Book\s?Doga, Sun 20 Dec at 09:30$/);
	});

	it("links Book to sign-in with the slot return path when signed out", async () => {
		await renderPage({ class: "doga" });
		const href = screen.getByRole("link", { name: /^Book/ }).getAttribute("href")!;
		const url = new URL(href, "http://x");
		expect(url.pathname).toBe("/sign-in");
		expect(url.searchParams.get("need")).toBe("owner");
		expect(url.searchParams.get("next")).toBe("/book?slot=doga-slot&at=2026-12-20T09%3A30%3A00.000Z");
	});

	it("offers Join waitlist, not Book, on a full session, through sign-in when signed out", async () => {
		listUpcomingSessions.mockResolvedValue([make("doga", "Doga", "2026-12-20T09:30:00Z", 8)]);
		await renderPage();
		const link = screen.getByRole("link", { name: /^Join waitlist\s?Doga, Sun 20 Dec at 09:30$/ });
		const url = new URL(link.getAttribute("href")!, "http://localhost");
		expect(url.pathname).toBe("/sign-in");
		expect(url.searchParams.get("next")).toBe("/book?slot=doga-slot&at=2026-12-20T09%3A30%3A00.000Z");
		expect(screen.queryByRole("link", { name: /^Book/ })).not.toBeInTheDocument();
		expect(screen.queryByRole("button", { name: /^Full/ })).not.toBeInTheDocument();
	});

	it.each([
		["held", "Claim spot"],
		["waiting", "On waitlist"],
	] as const)("shows the owner's %s place on a full session as %s", async (ownerPlace, name) => {
		getSignedInUser.mockResolvedValue({ id: "u", role: "OWNER", demoSessionId: "d" });
		listUpcomingSessions.mockResolvedValue([{ ...make("doga", "Doga", "2026-12-20T09:30:00Z", 8), ownerPlace }]);
		await renderPage();
		expect(screen.getByRole("link", { name: new RegExp(`^${name}\\s?Doga`) })).toHaveAttribute(
			"href",
			`/book/${encodeURIComponent("doga-2026-12-20T09:30:00Z")}`,
		);
	});

	it("announces the result politely: all sessions, one session for a class, none", async () => {
		const { unmount } = await renderPage();
		expect(screen.getByText("Showing 3 sessions")).toHaveAttribute("aria-live", "polite");
		unmount();
		await renderPage({ class: "doga" });
		expect(screen.getByText("Showing 1 session for Doga")).toHaveAttribute("aria-live", "polite");
	});

	it("announces zero sessions for the chosen class", async () => {
		listUpcomingSessions.mockResolvedValue([make("puppy-flow", "Puppy Flow", "2026-12-20T09:30:00Z")]);
		await renderPage({ class: "doga" });
		expect(screen.getByText("Showing 0 sessions for Doga")).toBeInTheDocument();
	});

	it("does not name a class in the announcement for an unknown slug", async () => {
		await renderPage({ class: "nope" });
		expect(screen.getByText("Showing 3 sessions")).toBeInTheDocument();
	});

	it("is titled Dog yoga timetable with the canonical path unchanged", () => {
		expect(metadata.title).toBe("Dog yoga timetable");
		expect(metadata.alternates?.canonical).toMatch(/\/timetable$/);
	});
});

describe("TimetableStatusRegion", () => {
	it("keeps one live region mounted and changes its text when the summary changes", async () => {
		const { TimetableSummary } = await import("@/app/timetable/_components/TimetableStatus");
		const { rerender } = render(
			<TimetableStatusRegion>
				<TimetableSummary text="Showing 3 sessions" />
			</TimetableStatusRegion>,
		);
		const region = screen.getByText("Showing 3 sessions");
		expect(region).toHaveAttribute("aria-live", "polite");
		rerender(
			<TimetableStatusRegion>
				<TimetableSummary text="Showing 1 session for Doga" />
			</TimetableStatusRegion>,
		);
		expect(region).toBeInTheDocument();
		expect(region).toHaveTextContent("Showing 1 session for Doga");
	});
});
