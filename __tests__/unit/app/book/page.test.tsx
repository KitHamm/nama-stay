import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { requireOwnerPage, findBookingSession, listBookingDogOptions, listAlternativeSessions, findSessionIdBySlot, notFound, redirect } =
	vi.hoisted(() => ({
		requireOwnerPage: vi.fn(),
		findBookingSession: vi.fn(),
		listBookingDogOptions: vi.fn(),
		listAlternativeSessions: vi.fn(),
		findSessionIdBySlot: vi.fn(),
		notFound: vi.fn(() => {
			throw new Error("NOT_FOUND");
		}),
		redirect: vi.fn((to: string) => {
			throw new Error(`REDIRECT:${to}`);
		}),
	}));
vi.mock("server-only", () => ({}));
vi.mock("next/server", () => ({ connection: async () => undefined }));
vi.mock("next/navigation", () => ({ notFound, redirect }));
vi.mock("@/lib/dal", () => ({ requireOwnerPage }));
vi.mock("@/lib/dal/bookings", () => ({ findBookingSession, listBookingDogOptions, listAlternativeSessions, findSessionIdBySlot }));
vi.mock("@/app/actions/bookings", () => ({ bookSession: vi.fn() }));
vi.mock("@/app/actions/waitlist", () => ({ joinWaitlist: vi.fn(), claimSpots: vi.fn(), declineSpots: vi.fn() }));

const { default: BookSessionPage } = await import("@/app/book/[id]/page");
const { default: BookBySlotPage } = await import("@/app/book/page");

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

async function renderById(id = "s1") {
	const ui = await BookSessionPage({ params: Promise.resolve({ id }) } as unknown as Parameters<typeof BookSessionPage>[0]);
	return render(ui);
}

describe("Book a session page", () => {
	beforeEach(() => {
		vi.clearAllMocks();
		vi.useFakeTimers({ toFake: ["Date"] });
		vi.setSystemTime(NOW);
		requireOwnerPage.mockResolvedValue({ user: {} });
		findBookingSession.mockResolvedValue(session());
		listBookingDogOptions.mockResolvedValue([dog]);
		listAlternativeSessions.mockResolvedValue([]);
	});

	it("gates on the owner page check for the session's own path", async () => {
		await renderById("s1");
		expect(requireOwnerPage).toHaveBeenCalledWith("/book/s1");
	});

	it("shows the breadcrumb, title, summary and the form", async () => {
		await renderById();
		expect(screen.getByRole("link", { name: "Back to timetable" })).toHaveAttribute("href", "/timetable");
		expect(screen.getByRole("heading", { level: 1, name: "Book a session" })).toBeInTheDocument();
		expect(screen.getByText("Puppy Flow")).toBeInTheDocument();
		expect(screen.getByRole("checkbox", { name: /Biscuit/ })).toBeInTheDocument();
		expect(listAlternativeSessions).not.toHaveBeenCalled();
	});

	it("is a 404 for an unknown or another demo's session", async () => {
		findBookingSession.mockResolvedValue(null);
		await expect(renderById("nope")).rejects.toThrow("NOT_FOUND");
	});

	it("shows the started state for a session that has started", async () => {
		findBookingSession.mockResolvedValue(session({ startsAt: new Date("2026-12-19T11:00:00Z") }));
		await renderById();
		expect(screen.getByText("This session has already started.")).toBeInTheDocument();
		expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
	});

	it("shows Add a dog first with no live dogs", async () => {
		listBookingDogOptions.mockResolvedValue([]);
		await renderById();
		expect(screen.getByText("Add a dog first")).toBeInTheDocument();
	});

	it("shows the full state with same-class alternatives", async () => {
		findBookingSession.mockResolvedValue(session({ spotsLeft: 0 }));
		listAlternativeSessions.mockResolvedValue([{ id: "s2", startsAt: new Date("2026-12-22T09:00:00Z") }]);
		await renderById();
		expect(screen.getByText("This session is full.")).toBeInTheDocument();
		expect(screen.getByText("Tue 22 Dec, 09:00")).toBeInTheDocument();
		expect(screen.getByRole("link", { name: /^Book/ })).toHaveAttribute("href", "/book/s2");
	});

	const juniper = { ...dog, id: "d2", name: "Juniper" };
	const held = { ...dog, place: { kind: "held", until: new Date("2026-12-19T14:00:00Z") } };

	it("shows a full session with the form to join the waitlist", async () => {
		findBookingSession.mockResolvedValue(session({ spotsLeft: 0 }));
		listBookingDogOptions.mockResolvedValue([dog, { ...juniper, place: { kind: "waiting" } }]);
		await renderById();
		expect(screen.getByText("This session is full.")).toBeInTheDocument();
		expect(screen.getByRole("group", { name: "Which dogs should wait?" })).toBeInTheDocument();
		expect(screen.getByRole("checkbox", { name: /Biscuit/ })).toBeEnabled();
		expect(screen.getByRole("checkbox", { name: /Juniper/ })).toBeDisabled();
		expect(screen.getByRole("button", { name: "Join waitlist" })).toBeInTheDocument();
	});

	it("shows a full session with no dog left to tick without the Join button", async () => {
		findBookingSession.mockResolvedValue(session({ spotsLeft: 0 }));
		listBookingDogOptions.mockResolvedValue([
			{ ...dog, alreadyBooked: true },
			{ ...juniper, place: { kind: "waiting" } },
		]);
		await renderById();
		expect(screen.queryByRole("button", { name: "Join waitlist" })).not.toBeInTheDocument();
		expect(screen.getByText("Your dogs are already booked or waiting.")).toBeInTheDocument();
		expect(screen.getByRole("link", { name: "View my bookings" })).toHaveAttribute("href", "/account");
	});

	it("shows only the hold when every dog is held: ticked, with the deadline, Claim spot and Decline", async () => {
		findBookingSession.mockResolvedValue(session({ spotsLeft: 0 }));
		listBookingDogOptions.mockResolvedValue([held]);
		await renderById();
		expect(screen.getByRole("heading", { name: "A spot is held for Biscuit" })).toBeInTheDocument();
		expect(screen.getByRole("checkbox", { name: /Biscuit/ })).toBeChecked();
		expect(screen.getByText("Held until 14:00")).toBeInTheDocument();
		expect(screen.getByRole("button", { name: /^Claim spot/ })).toBeInTheDocument();
		expect(screen.getByRole("button", { name: /^Decline/ })).toBeInTheDocument();
		expect(screen.queryByText("This session is full.")).not.toBeInTheDocument();
		expect(screen.queryByRole("button", { name: "Join waitlist" })).not.toBeInTheDocument();
	});

	it("puts the hold first, then the booking form for the other dogs when spots are on sale", async () => {
		listBookingDogOptions.mockResolvedValue([held, juniper]);
		await renderById();
		const hold = screen.getByRole("group", { name: "Which dogs are taking their spot?" });
		const booking = screen.getByRole("group", { name: "Which dogs are coming?" });
		expect(hold.compareDocumentPosition(booking) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
		expect(screen.getAllByRole("checkbox", { name: /Biscuit/ })).toHaveLength(1);
		expect(booking).toHaveTextContent("Juniper");
		expect(booking).not.toHaveTextContent("Biscuit");
	});

	it("puts the hold first, then joining for the other dogs when no spot is on sale", async () => {
		findBookingSession.mockResolvedValue(session({ spotsLeft: 0 }));
		listBookingDogOptions.mockResolvedValue([held, juniper]);
		await renderById();
		expect(screen.getByRole("group", { name: "Which dogs are taking their spot?" })).toBeInTheDocument();
		const joining = screen.getByRole("group", { name: "Which dogs should wait?" });
		expect(joining).toHaveTextContent("Juniper");
		expect(joining).not.toHaveTextContent("Biscuit");
	});

	const otherDogsHeading = () => screen.queryByRole("heading", { level: 2, name: "Your other dogs" });

	it("heads the form for the other dogs, under the held spot", async () => {
		listBookingDogOptions.mockResolvedValue([held, juniper]);
		await renderById();
		const heading = screen.getByRole("heading", { level: 2, name: "Your other dogs" });
		const hold = screen.getByRole("group", { name: "Which dogs are taking their spot?" });
		const booking = screen.getByRole("group", { name: "Which dogs are coming?" });
		expect(hold.compareDocumentPosition(heading) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
		expect(heading.compareDocumentPosition(booking) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
	});

	it.each([
		["without a hold", [dog, juniper], {}],
		["with a hold and no other dog", [held], {}],
		["once the session has started", [held, juniper], { startsAt: new Date("2026-12-19T11:00:00Z") }],
	])("has no other-dogs heading %s", async (_label, dogs, over) => {
		findBookingSession.mockResolvedValue(session(over));
		listBookingDogOptions.mockResolvedValue(dogs);
		await renderById();
		expect(otherDogsHeading()).not.toBeInTheDocument();
	});

	it("tells an owner with a hold that no other spots are free, not that the session is full", async () => {
		findBookingSession.mockResolvedValue(session({ spotsLeft: 0 }));
		listBookingDogOptions.mockResolvedValue([held, juniper]);
		await renderById();
		expect(screen.getByText("No other spots are free.")).toBeInTheDocument();
		expect(screen.queryByText("This session is full.")).not.toBeInTheDocument();
	});

	it("keeps the same form for the other dogs when the hold goes", async () => {
		listBookingDogOptions.mockResolvedValue([held, juniper]);
		const view = await renderById();
		const checkbox = screen.getByRole("checkbox", { name: /Juniper/ });

		listBookingDogOptions.mockResolvedValue([juniper]);
		view.rerender(await BookSessionPage({ params: Promise.resolve({ id: "s1" }) } as unknown as Parameters<typeof BookSessionPage>[0]));

		expect(otherDogsHeading()).not.toBeInTheDocument();
		expect(screen.getByRole("checkbox", { name: /Juniper/ })).toBe(checkbox);
	});

	it("shows no hold once the session has started", async () => {
		findBookingSession.mockResolvedValue(session({ startsAt: new Date("2026-12-19T11:00:00Z"), spotsLeft: 0 }));
		listBookingDogOptions.mockResolvedValue([held]);
		await renderById();
		expect(screen.getByText("This session has already started.")).toBeInTheDocument();
		expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
	});
});

describe("Book by slot page", () => {
	const AT = "2026-12-22T09:30:00.000Z";
	const render_ = (params: Record<string, string | string[] | undefined>) =>
		BookBySlotPage({ searchParams: Promise.resolve(params) } as unknown as Parameters<typeof BookBySlotPage>[0]);

	beforeEach(() => {
		vi.clearAllMocks();
		vi.useFakeTimers({ toFake: ["Date"] });
		vi.setSystemTime(NOW);
		requireOwnerPage.mockResolvedValue({ user: {} });
		findSessionIdBySlot.mockResolvedValue(null);
	});

	it("redirects a valid pair to the visitor's own session", async () => {
		findSessionIdBySlot.mockResolvedValue("own1");
		await expect(render_({ slot: "tue-senior", at: AT })).rejects.toThrow("REDIRECT:/book/own1");
		expect(findSessionIdBySlot).toHaveBeenCalledWith("tue-senior", new Date(AT));
	});

	it("gates before resolving, with the slot link as the return path", async () => {
		findSessionIdBySlot.mockResolvedValue("own1");
		await expect(render_({ slot: "tue-senior", at: AT })).rejects.toThrow();
		expect(requireOwnerPage).toHaveBeenCalledWith(`/book?slot=tue-senior&at=${encodeURIComponent(AT)}`);
	});

	it.each([
		["an unknown slug", { slot: "nope", at: AT }],
		["a malformed instant", { slot: "tue-senior", at: "soon" }],
		["a non-canonical instant", { slot: "tue-senior", at: "2026-12-22T09:30:00Z" }],
		["a missing slot", { at: AT }],
		["a missing instant", { slot: "tue-senior" }],
		["a repeated slot", { slot: ["tue-senior", "tue-senior"], at: AT }],
	])("is a 404 for %s", async (_label, params) => {
		await expect(render_(params)).rejects.toThrow("NOT_FOUND");
		expect(findSessionIdBySlot).not.toHaveBeenCalled();
	});

	it("is a 404 for a future pair with no session", async () => {
		await expect(render_({ slot: "tue-senior", at: AT })).rejects.toThrow("NOT_FOUND");
	});

	it("shows the started state for a past pair with no session", async () => {
		const ui = await render_({ slot: "tue-senior", at: "2026-12-15T09:30:00.000Z" });
		render(ui);
		expect(screen.getByText("This session has already started.")).toBeInTheDocument();
		expect(screen.getByRole("link", { name: "View timetable" })).toHaveAttribute("href", "/timetable");
	});
});
