import { render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { BookingSession } from "@/lib/dal/bookings";

const { requireOwnerPage, findBookingSession, listBookingDogOptions, listAlternativeSessions } = vi.hoisted(() => ({
	requireOwnerPage: vi.fn(),
	findBookingSession: vi.fn(),
	listBookingDogOptions: vi.fn(),
	listAlternativeSessions: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("next/server", () => ({ connection: async () => undefined }));
vi.mock("next/navigation", () => ({ notFound: vi.fn(), redirect: vi.fn() }));
vi.mock("@/lib/dal", () => ({ requireOwnerPage }));
vi.mock("@/lib/dal/bookings", () => ({ findBookingSession, listBookingDogOptions, listAlternativeSessions }));
vi.mock("@/app/actions/bookings", () => ({ bookSession: vi.fn() }));
vi.mock("@/app/actions/waitlist", () => ({ joinWaitlist: vi.fn(), claimSpots: vi.fn(), declineSpots: vi.fn() }));

const { default: BookSessionPage } = await import("@/app/book/[id]/page");

const session = (over: Partial<BookingSession> = {}): BookingSession => ({
	id: "s1",
	startsAt: new Date("2027-01-03T15:00:00Z"),
	endsAt: new Date("2027-01-03T16:30:00Z"),
	capacity: 8,
	spotsLeft: 3,
	classTypeId: "c1",
	classType: { slug: "senior", name: "Senior Dog Gentle Stretch", ownerAttends: false },
	instructor: { name: "Ravi Menon" },
	special: { title: "The Long Lie Down", note: "Snoring is permitted.", detailsKey: "the-key" },
	...over,
});
const dog = { id: "d1", name: "Biscuit", breed: "Beagle", ageYears: 6, notes: null, avatar: 0, alreadyBooked: false };

const renderPage = async () =>
	render(await BookSessionPage({ params: Promise.resolve({ id: "s1" }) } as unknown as Parameters<typeof BookSessionPage>[0]));

describe("a special's booking page", () => {
	beforeEach(() => {
		vi.clearAllMocks();
		vi.useFakeTimers({ toFake: ["Date"] });
		vi.setSystemTime(new Date("2026-12-19T12:00:00Z"));
		requireOwnerPage.mockResolvedValue({ user: {} });
		findBookingSession.mockResolvedValue(session());
		listBookingDogOptions.mockResolvedValue([dog]);
		listAlternativeSessions.mockResolvedValue([]);
	});
	afterEach(() => vi.useRealTimers());

	it("is headed by its title, with the class, the note and its own time", async () => {
		await renderPage();
		expect(screen.getByRole("heading", { level: 2, name: "The Long Lie Down" })).toBeInTheDocument();
		expect(screen.getByText("Special session")).toBeInTheDocument();
		expect(screen.getByText("Senior Dog Gentle Stretch")).toBeInTheDocument();
		expect(screen.getByText("Snoring is permitted.")).toBeInTheDocument();
		expect(screen.getByText("Sunday 3 January, 15:00 to 16:30")).toBeInTheDocument();
	});

	it("sends back the details it showed with the booking", async () => {
		const { container } = await renderPage();
		expect(container.querySelector('input[type="hidden"][name="shownDetails"]')).toHaveValue("the-key");
	});

	it("sends no details for a weekly session and shows no special heading", async () => {
		findBookingSession.mockResolvedValue(session({ special: undefined }));
		const { container } = await renderPage();
		expect(container.querySelector('input[name="shownDetails"]')).toBeNull();
		expect(screen.getByRole("heading", { level: 2, name: "Senior Dog Gentle Stretch" })).toBeInTheDocument();
		expect(screen.queryByText("Special session")).not.toBeInTheDocument();
	});

	it("has no note paragraph without a note", async () => {
		findBookingSession.mockResolvedValue(session({ special: { title: "Quiet", note: null, detailsKey: "k" } }));
		await renderPage();
		expect(screen.queryByText("Snoring is permitted.")).not.toBeInTheDocument();
	});

	it("asks for the class's other sessions when it is full", async () => {
		findBookingSession.mockResolvedValue(session({ spotsLeft: 0 }));
		await renderPage();
		expect(listAlternativeSessions).toHaveBeenCalledWith(expect.objectContaining({ classTypeId: "c1" }), expect.any(Date));
	});
});
