import { render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { requireOwnerPage, listOwnerBookings, listOwnerWaitlist } = vi.hoisted(() => ({
	requireOwnerPage: vi.fn(),
	listOwnerBookings: vi.fn(),
	listOwnerWaitlist: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/dal", () => ({ requireOwnerPage }));
vi.mock("@/lib/dal/bookings", () => ({ listOwnerBookings, listOwnerWaitlist }));
vi.mock("@/app/actions/waitlist", () => ({ leaveWaitlist: vi.fn() }));
vi.mock("@/app/actions/bookings", () => ({ cancelBooking: vi.fn() }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }) }));

const { default: AccountPage } = await import("@/app/account/page");
const { LiveStatusRegion } = await import("@/components/LiveStatus");
const { SessionCard } = await import("@/app/timetable/_components/SessionCard");

const NOW = new Date("2026-12-19T12:00:00Z");

const row = (id: string, startsAt: string, cancelled: boolean, className: string) => ({
	id,
	startsAt: new Date(startsAt),
	endsAt: new Date(new Date(startsAt).getTime() + 3_600_000),
	className,
	ownerAttends: false,
	instructorName: "Imogen Aldous",
	dogs: [{ id: "d1", name: "Biscuit", avatar: 0 }],
	cancelled,
});

async function renderAccount() {
	const ui = await AccountPage();
	return render(<LiveStatusRegion>{ui}</LiveStatusRegion>);
}
const rowOf = (className: string) => screen.getByText(className).closest("tr")!;

describe("My bookings, cancelled sessions", () => {
	beforeEach(() => {
		vi.clearAllMocks();
		vi.useFakeTimers({ toFake: ["Date"] });
		vi.setSystemTime(NOW);
		requireOwnerPage.mockResolvedValue({ user: { name: "Kit" } });
		listOwnerWaitlist.mockResolvedValue([]);
	});
	afterEach(() => vi.useRealTimers());

	it("shows a Cancelled badge and no Cancel button in Upcoming, leaving running bookings as they were", async () => {
		listOwnerBookings.mockResolvedValue({
			upcoming: [row("b1", "2026-12-20T10:00:00Z", true, "Doga"), row("b2", "2026-12-21T10:00:00Z", false, "Puppy Flow")],
			past: [],
		});
		await renderAccount();

		const cancelled = within(rowOf("Doga"));
		expect(cancelled.getByText("Cancelled")).toBeInTheDocument();
		expect(cancelled.queryByRole("button")).not.toBeInTheDocument();
		const noActions = cancelled.getByText("No actions");
		expect(noActions).toHaveClass("text-ink-muted");
		expect(noActions).not.toHaveClass("sr-only");
		expect(cancelled.queryByText(/^(–|None)$/)).not.toBeInTheDocument();
		const running = within(rowOf("Puppy Flow"));
		expect(running.queryByText("Cancelled")).not.toBeInTheDocument();
		expect(running.getByRole("button", { name: /^Cancel/ })).toBeInTheDocument();
	});

	it("keeps the class name and both badges together in one element that wraps with a gap", async () => {
		listOwnerBookings.mockResolvedValue({
			upcoming: [{ ...row("b1", "2026-12-20T10:00:00Z", true, "Doga"), ownerAttends: true }],
			past: [],
		});
		await renderAccount();

		const group = screen.getByText("Doga").parentElement!;
		expect(group).toHaveClass("flex", "flex-wrap");
		expect(group.className).toMatch(/\bgap-/);
		expect(within(group).getByText("Owner joins")).toBeInTheDocument();
		expect(within(group).getByText("Cancelled")).toBeInTheDocument();
	});

	it.each([
		["in progress", "2026-12-19T11:30:00Z"],
		["over", "2026-12-18T10:00:00Z"],
	])("shows Cancelled as the status in Past, not %s", async (_label, startsAt) => {
		listOwnerBookings.mockResolvedValue({ upcoming: [], past: [row("p1", startsAt, true, "Doga")] });
		await renderAccount();
		const past = within(rowOf("Doga"));
		expect(past.getByText("Cancelled")).toBeInTheDocument();
		expect(past.queryByText("Finished")).not.toBeInTheDocument();
		expect(past.queryByText("In progress")).not.toBeInTheDocument();
		expect(past.queryByRole("button")).not.toBeInTheDocument();
	});
});

describe("SessionCard, cancelled", () => {
	const session = {
		id: "s1",
		startsAt: new Date("2026-12-20T10:00:00Z"),
		endsAt: new Date("2026-12-20T11:00:00Z"),
		capacity: 8,
		classType: { slug: "doga", name: "Doga", durationMinutes: 60, ownerAttends: true },
		instructor: { slug: "ada", name: "Ada Paws" },
	};

	it.each([5, 0])("says Cancelled in place of the spots (%i left) and has no button", (spotsLeft) => {
		render(<SessionCard session={session} dayLabel="Sun 20 Dec" spotsLeft={spotsLeft} bookHref="/book/s1" cancelled />);
		expect(screen.getByText("Cancelled")).toBeInTheDocument();
		expect(screen.getByText("Owner joins")).toBeInTheDocument();
		expect(screen.queryByText(/spots? left|^Full$/)).not.toBeInTheDocument();
		expect(screen.queryByRole("link")).not.toBeInTheDocument();
		expect(screen.queryByRole("button")).not.toBeInTheDocument();
	});
});
