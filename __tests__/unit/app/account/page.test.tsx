import { act, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { requireOwnerPage, listOwnerBookings, listOwnerWaitlist, cookieGet } = vi.hoisted(() => ({
	requireOwnerPage: vi.fn(),
	listOwnerBookings: vi.fn(),
	listOwnerWaitlist: vi.fn(),
	cookieGet: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/dal", () => ({ requireOwnerPage }));
vi.mock("@/lib/dal/bookings", () => ({ listOwnerBookings, listOwnerWaitlist }));
vi.mock("@/app/actions/waitlist", () => ({ leaveWaitlist: vi.fn() }));
vi.mock("@/app/actions/bookings", () => ({ cancelBooking: vi.fn() }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: cookieGet }) }));

const { default: AccountPage, metadata } = await import("@/app/account/page");
const { default: AccountError } = await import("@/app/account/error");
const { LiveStatusRegion } = await import("@/components/LiveStatus");
const { encodeBookingFlash } = await import("@/lib/bookings/flash");

const NOW = new Date("2026-12-19T12:00:00Z");

type Row = {
	id: string;
	startsAt: Date;
	endsAt: Date;
	className: string;
	ownerAttends: boolean;
	instructorName: string;
	dogs: { id: string; name: string; avatar: number }[];
};

const row = (id: string, startsAt: string, over: Partial<Row> = {}): Row => ({
	id,
	startsAt: new Date(startsAt),
	endsAt: new Date(new Date(startsAt).getTime() + 60 * 60_000),
	className: "Puppy Flow",
	ownerAttends: false,
	instructorName: "Imogen Aldous",
	dogs: [{ id: "d1", name: "Biscuit", avatar: 0 }],
	...over,
});

async function renderPage() {
	const ui = await AccountPage();
	return render(<LiveStatusRegion>{ui}</LiveStatusRegion>);
}

describe("My bookings page", () => {
	beforeEach(() => {
		vi.clearAllMocks();
		vi.useFakeTimers({ toFake: ["Date"] });
		vi.setSystemTime(NOW);
		requireOwnerPage.mockResolvedValue({ user: { name: "Kit" } });
		listOwnerBookings.mockResolvedValue({ upcoming: [], past: [] });
		listOwnerWaitlist.mockResolvedValue([]);
		cookieGet.mockReturnValue(undefined);
	});

	afterEach(() => {
		vi.useRealTimers();
	});

	// The flash reaches the live region a moment after it shows, so these tests control that moment.
	const fakeAnnouncementTimers = () => {
		vi.useFakeTimers({ toFake: ["Date", "setTimeout", "clearTimeout"] });
		vi.setSystemTime(NOW);
	};
	const announce = () => act(() => vi.runOnlyPendingTimers());
	const liveText = (container: HTMLElement) => container.querySelector("[aria-live='polite']")?.textContent;

	const entry = (id: string, startsAt: string, dogName: string, place: unknown) => ({
		id,
		sessionId: `s-${id}`,
		startsAt: new Date(startsAt),
		endsAt: new Date(new Date(startsAt).getTime() + 60 * 60_000),
		className: "Doga",
		ownerAttends: true,
		dog: { id: `dog-${id}`, name: dogName, avatar: 0 },
		place,
	});

	it("shows the Waitlist table between Upcoming and Past with place or deadline, Leave or Claim spot", async () => {
		listOwnerBookings.mockResolvedValue({
			upcoming: [row("b1", "2026-12-20T10:00:00Z")],
			past: [row("p1", "2026-12-18T09:00:00Z")],
		});
		listOwnerWaitlist.mockResolvedValue([
			entry("w1", "2026-12-20T10:00:00Z", "Biscuit", { kind: "held", until: new Date("2026-12-19T13:30:00Z") }),
			entry("w2", "2026-12-20T10:00:00Z", "Juniper", { kind: "waiting", number: 1 }),
		]);
		await renderPage();

		expect(screen.getAllByRole("table").map((table) => table.querySelector("caption")?.textContent)).toEqual([
			"Upcoming",
			"Waitlist",
			"Past",
		]);
		const rows = within(screen.getByRole("table", { name: "Waitlist" }))
			.getAllByRole("row")
			.slice(1);
		expect(rows[0]).toHaveTextContent("Held until 13:30");
		expect(rows[0]).toHaveTextContent("Sun 20 Dec, 10:00 to 11:00");
		expect(within(rows[0]).getByRole("link", { name: /^Claim spot\s?Biscuit, Doga, Sun 20 Dec at 10:00$/ })).toHaveAttribute(
			"href",
			"/book/s-w1",
		);
		expect(within(rows[0]).queryByRole("button")).not.toBeInTheDocument();
		expect(rows[1]).toHaveTextContent("Number 1 in line");
		expect(within(rows[1]).getByRole("button", { name: /^Leave\s?the waitlist: Juniper, Doga, Sun 20 Dec at 10:00$/ })).toHaveAttribute(
			"type",
			"submit",
		);
	});

	it("shows no Waitlist table when there is nothing on it", async () => {
		await renderPage();
		expect(screen.queryByRole("table", { name: "Waitlist" })).not.toBeInTheDocument();
	});

	it("gates on the owner page check for /account and is titled My bookings", async () => {
		await renderPage();
		expect(requireOwnerPage).toHaveBeenCalledWith("/account");
		expect(metadata).toMatchObject({ title: "My bookings" });
	});

	it("shows the eyebrow, title and both buttons, and keeps the demo note", async () => {
		await renderPage();
		expect(screen.getByText("Signed in as Kit")).toBeInTheDocument();
		expect(screen.getByRole("heading", { level: 1, name: "My bookings" })).toBeInTheDocument();
		expect(screen.getByRole("link", { name: "Book a session" })).toHaveAttribute("href", "/timetable");
		expect(screen.getByRole("link", { name: "My dogs" })).toHaveAttribute("href", "/dogs");
		expect(screen.getByText(/deleted 24 hours after it was created/)).toBeInTheDocument();
		expect(screen.queryByText("Your account")).not.toBeInTheDocument();
	});

	it("shows the empty state, and no Past table, when nothing is booked", async () => {
		await renderPage();
		expect(screen.getByText("No upcoming bookings")).toBeInTheDocument();
		expect(
			screen.getByText("When you book a session it will appear here. The timetable shows the next seven days."),
		).toBeInTheDocument();
		expect(screen.getByRole("link", { name: "View timetable" })).toHaveAttribute("href", "/timetable");
		expect(screen.queryByRole("table")).not.toBeInTheDocument();
	});

	it("shows upcoming bookings in the given order with dogs, instructor, Owner joins and a Cancel per row", async () => {
		listOwnerBookings.mockResolvedValue({
			upcoming: [
				row("b1", "2026-12-20T10:00:00Z", {
					className: "Doga",
					ownerAttends: true,
					dogs: [
						{ id: "d1", name: "Biscuit", avatar: 0 },
						{ id: "d2", name: "Juniper", avatar: 3 },
					],
				}),
				row("b2", "2026-12-21T09:00:00Z"),
			],
			past: [],
		});
		await renderPage();
		const table = screen.getByRole("table", { name: "Upcoming" });
		const rows = within(table).getAllByRole("row").slice(1);
		expect(rows).toHaveLength(2);
		expect(rows[0]).toHaveTextContent("Doga");
		expect(rows[0]).toHaveTextContent("Owner joins");
		expect(rows[0]).toHaveTextContent("Sun 20 Dec, 10:00 to 11:00");
		expect(rows[0]).toHaveTextContent("Biscuit, Juniper");
		expect(rows[0]).toHaveTextContent("Imogen Aldous");
		expect(rows[1]).not.toHaveTextContent("Owner joins");
		expect(within(table).getAllByRole("button", { name: /^Cancel/ })).toHaveLength(2);
		expect(within(table).getByRole("button", { name: /^Cancel\s?Doga, Sun 20 Dec at 10:00$/ })).toBeInTheDocument();
	});

	it("shows the Past table with In progress and Finished statuses, in the given order, without Cancel", async () => {
		listOwnerBookings.mockResolvedValue({
			upcoming: [],
			past: [row("p1", "2026-12-19T11:30:00Z"), row("p2", "2026-12-18T09:00:00Z")],
		});
		await renderPage();
		const table = screen.getByRole("table", { name: "Past" });
		const rows = within(table).getAllByRole("row").slice(1);
		expect(rows[0]).toHaveTextContent("In progress");
		expect(rows[1]).toHaveTextContent("Finished");
		expect(within(table).queryByRole("button")).not.toBeInTheDocument();
		expect(screen.getByText("No upcoming bookings")).toBeInTheDocument();
	});

	it("shows a removed dog's name on a past row", async () => {
		listOwnerBookings.mockResolvedValue({
			upcoming: [],
			past: [row("p1", "2026-12-18T09:00:00Z", { dogs: [{ id: "gone", name: "Removed Rex", avatar: 4 }] })],
		});
		await renderPage();
		expect(screen.getByText("Removed Rex")).toBeInTheDocument();
	});

	it("shows the flash once from its cookie, announced through the live region", async () => {
		fakeAnnouncementTimers();
		cookieGet.mockReturnValue({
			value: encodeBookingFlash({
				kind: "booked",
				dogs: ["Biscuit", "Juniper"],
				className: "Doga",
				startsAt: "2026-12-20T10:00:00.000Z",
			}),
		});
		const { container } = await renderPage();
		expect(screen.getByText("Booking confirmed.")).toBeInTheDocument();
		expect(screen.getAllByText(/Biscuit and Juniper are booked into Doga on Sun 20 Dec at 10:00/).length).toBeGreaterThan(0);
		// The region is there empty first: screen readers announce a change to it, not text it arrives with.
		expect(liveText(container)).toBe("");
		announce();
		expect(liveText(container)).toMatch(/^Booking confirmed\. Biscuit and Juniper are booked into Doga on Sun 20 Dec at 10:00/);
	});

	it("deletes the flash cookie when it shows", async () => {
		const write = vi.spyOn(document, "cookie", "set");
		cookieGet.mockReturnValue({ value: encodeBookingFlash({ kind: "already-cancelled" }) });
		await renderPage();
		expect(String(write.mock.calls[0][0])).toMatch(/^booking-flash=;.*Max-Age=0.*Path=\/account/);
		write.mockRestore();
	});

	it("shows and announces a second identical flash afresh", async () => {
		fakeAnnouncementTimers();
		const write = vi.spyOn(document, "cookie", "set");
		const left = () => ({ value: encodeBookingFlash({ kind: "left", dog: "Biscuit" }) });
		const first = left();
		cookieGet.mockReturnValue(first);
		const view = await renderPage();
		const title = () => screen.getByText("Biscuit has left the waitlist.", { selector: "p.font-semibold" });
		const shown = title();
		announce();
		expect(liveText(view.container)).toBe("Biscuit has left the waitlist.");

		// The same cookie on a re-render is the same notice.
		view.rerender(<LiveStatusRegion>{await AccountPage()}</LiveStatusRegion>);
		expect(title()).toBe(shown);
		expect(write).toHaveBeenCalledTimes(1);

		cookieGet.mockReturnValue(left());
		view.rerender(<LiveStatusRegion>{await AccountPage()}</LiveStatusRegion>);
		expect(title()).not.toBe(shown);
		expect(write).toHaveBeenCalledTimes(2);
		// The region empties before it holds the same message again, so there is a change to announce.
		expect(liveText(view.container)).toBe("");
		announce();
		expect(liveText(view.container)).toBe("Biscuit has left the waitlist.");
		write.mockRestore();
	});

	it("shows nothing for a tampered flash cookie", async () => {
		cookieGet.mockReturnValue({ value: '{"kind":"booked","dogs":[],"className":"x","startsAt":"nope"}' });
		await renderPage();
		expect(screen.queryByText("Booking confirmed.")).not.toBeInTheDocument();
	});
});

describe("My bookings error boundary", () => {
	it("shows the error copy without the error's detail, and Try again retries", async () => {
		const retry = vi.fn();
		const { default: userEvent } = await import("@testing-library/user-event");
		render(<AccountError error={new Error("secret db detail")} retry={retry} />);
		expect(screen.getByText("We could not load your bookings.")).toBeInTheDocument();
		expect(screen.getByText("Nothing has been changed. Check your connection and try again.")).toBeInTheDocument();
		expect(screen.queryByText(/secret db detail/)).not.toBeInTheDocument();
		await userEvent.click(screen.getByRole("button", { name: "Try again" }));
		expect(retry).toHaveBeenCalledTimes(1);
	});
});
