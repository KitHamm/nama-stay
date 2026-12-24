import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { errPayload } from "@kithamm/action-response";
import type { BookingProblemPayload } from "@/lib/bookings/booking-rules";

const { requireOwnerPage, findBookingSession, listBookingDogOptions, listAlternativeSessions, bookSession, joinWaitlist, claimSpots } =
	vi.hoisted(() => ({
		requireOwnerPage: vi.fn(),
		findBookingSession: vi.fn(),
		listBookingDogOptions: vi.fn(),
		listAlternativeSessions: vi.fn(),
		bookSession: vi.fn(),
		joinWaitlist: vi.fn(),
		claimSpots: vi.fn(),
	}));
vi.mock("server-only", () => ({}));
vi.mock("next/server", () => ({ connection: async () => undefined }));
vi.mock("next/navigation", () => ({ notFound: vi.fn(), redirect: vi.fn() }));
vi.mock("@/lib/dal", () => ({ requireOwnerPage }));
vi.mock("@/lib/dal/bookings", () => ({ findBookingSession, listBookingDogOptions, listAlternativeSessions, findSessionIdBySlot: vi.fn() }));
vi.mock("@/app/actions/bookings", () => ({ bookSession }));
vi.mock("@/app/actions/waitlist", () => ({ joinWaitlist, claimSpots, declineSpots: vi.fn() }));

const { default: BookSessionPage } = await import("@/app/book/[id]/page");

const MESSAGE = "This session has been cancelled.";
const NOW = new Date("2026-12-19T12:00:00Z");

const session = (over: Record<string, unknown> = {}) => ({
	id: "s1",
	startsAt: new Date("2026-12-20T10:00:00Z"),
	endsAt: new Date("2026-12-20T11:00:00Z"),
	capacity: 6,
	spotsLeft: 3,
	classTypeId: "c1",
	classType: { slug: "puppy-flow", name: "Puppy Flow", ownerAttends: false },
	instructor: { name: "Imogen Aldous" },
	...over,
});
const dog = { id: "d1", name: "Biscuit", breed: "Beagle", ageYears: 6, notes: null, avatar: 0, alreadyBooked: false };
const held = { ...dog, place: { kind: "held", until: new Date("2026-12-19T14:00:00Z") } };
const juniper = { ...dog, id: "d2", name: "Juniper" };
const OTHERS = [{ id: "s2", startsAt: new Date("2026-12-22T09:00:00Z") }];

const page = () => BookSessionPage({ params: Promise.resolve({ id: "s1" }) } as unknown as Parameters<typeof BookSessionPage>[0]);
const renderPage = async () => render(await page());
const refusal = errPayload(MESSAGE, { problem: { kind: "cancelled" }, selected: ["d1"] } satisfies BookingProblemPayload, "CONFLICT");
const banner = () => screen.getByText(MESSAGE).closest<HTMLElement>("[tabindex]");

beforeEach(() => {
	vi.clearAllMocks();
	vi.useFakeTimers({ toFake: ["Date"] });
	vi.setSystemTime(NOW);
	requireOwnerPage.mockResolvedValue({ user: {} });
	findBookingSession.mockResolvedValue(session());
	listBookingDogOptions.mockResolvedValue([dog]);
	listAlternativeSessions.mockResolvedValue([]);
});
afterEach(() => vi.useRealTimers());

describe("the booking page of a cancelled session", () => {
	it("shows the summary marked Cancelled, the notice, the other sessions and no form", async () => {
		findBookingSession.mockResolvedValue(session({ cancelled: true }));
		listAlternativeSessions.mockResolvedValue(OTHERS);
		await renderPage();

		expect(screen.getByRole("heading", { level: 2, name: "Puppy Flow" })).toBeInTheDocument();
		expect(screen.getByText("Cancelled")).toBeInTheDocument();
		expect(screen.getByText("6 dogs")).toBeInTheDocument();
		expect(screen.queryByText(/spots? left/)).not.toBeInTheDocument();
		expect(screen.getByText(MESSAGE)).toBeInTheDocument();
		expect(screen.getByRole("heading", { name: "Other Puppy Flow sessions" })).toBeInTheDocument();
		expect(screen.getByRole("link", { name: /^Book/ })).toHaveAttribute("href", "/book/s2");
		expect(screen.queryByRole("link", { name: "View timetable" })).not.toBeInTheDocument();
		expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
		expect(screen.queryByRole("button")).not.toBeInTheDocument();
	});

	it("says pairs for a class the owner joins", async () => {
		findBookingSession.mockResolvedValue(session({ cancelled: true, classType: { slug: "doga", name: "Doga", ownerAttends: true } }));
		await renderPage();
		expect(screen.getByText("6 pairs")).toBeInTheDocument();
	});

	it("offers the timetable when there are no other sessions", async () => {
		findBookingSession.mockResolvedValue(session({ cancelled: true }));
		await renderPage();
		expect(screen.getByRole("link", { name: "View timetable" })).toHaveAttribute("href", "/timetable");
		expect(screen.queryByRole("heading", { name: /^Other/ })).not.toBeInTheDocument();
	});

	it.each([
		["with a held dog and another", { cancelled: true }, [held, juniper]],
		["when full with no dogs", { cancelled: true, spotsLeft: 0 }, []],
		["that has also started", { cancelled: true, startsAt: new Date("2026-12-19T11:00:00Z") }, [held]],
	])("shows only the cancelled state for a session %s", async (_label, over, dogs) => {
		findBookingSession.mockResolvedValue(session(over));
		listBookingDogOptions.mockResolvedValue(dogs);
		await renderPage();
		expect(screen.getAllByText(MESSAGE)).toHaveLength(1);
		expect(screen.queryByText("This session has already started.")).not.toBeInTheDocument();
		expect(screen.queryByText("Add a dog first")).not.toBeInTheDocument();
		expect(screen.queryByText("Your other dogs")).not.toBeInTheDocument();
		expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
		expect(screen.queryByRole("button")).not.toBeInTheDocument();
	});
});

describe("a page loaded before the session was cancelled", () => {
	/** The action refuses, and the revalidated page renders with the session cancelled. */
	async function pressThenRevalidate(action: typeof bookSession, button: RegExp) {
		action.mockResolvedValue(refusal);
		const view = await renderPage();
		await userEvent.click(screen.getByRole("button", { name: button }));
		await waitFor(() => expect(screen.getByText(MESSAGE)).toBeInTheDocument());
		await waitFor(() => expect(banner()).toHaveFocus());
		findBookingSession.mockResolvedValue(session({ cancelled: true }));
		view.rerender(await page());
		expect(screen.getAllByText(MESSAGE)).toHaveLength(1);
		expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
	}

	it("answers Confirm booking with the notice, once, with focus", async () => {
		await pressThenRevalidate(bookSession, /^Confirm booking/);
	});

	it("answers Join waitlist with the notice", async () => {
		findBookingSession.mockResolvedValue(session({ spotsLeft: 0 }));
		await pressThenRevalidate(joinWaitlist, /^Join waitlist/);
	});

	it("answers Claim spot with the notice, once, with focus", async () => {
		findBookingSession.mockResolvedValue(session({ spotsLeft: 0 }));
		listBookingDogOptions.mockResolvedValue([held, juniper]);
		await pressThenRevalidate(claimSpots, /^Claim spot/);
	});
});
