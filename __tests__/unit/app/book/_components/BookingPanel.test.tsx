import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { err, errPayload } from "@kithamm/action-response";
import { BookingPanel } from "@/app/book/_components/BookingPanel";
import type { BookingProblemPayload } from "@/lib/bookings/booking-rules";
import type { BookingDogOption } from "@/lib/dal/bookings";

const dog = (id: string, name: string, over: Partial<BookingDogOption> = {}): BookingDogOption => ({
	id,
	name,
	breed: "Beagle",
	ageYears: 6,
	notes: null,
	avatar: 0,
	alreadyBooked: false,
	...over,
});

const DOGS = [dog("d1", "Biscuit"), dog("d2", "Juniper", { breed: "Border Collie", ageYears: 1 })];

type Props = Parameters<typeof BookingPanel>[0];

function renderPanel(over: Partial<Props> = {}) {
	const bookAction = vi.fn(async () => err("x", "SERVER"));
	const props: Props = {
		status: "open",
		classSlug: "puppy-flow",
		className: "Puppy Flow",
		ownerAttends: false,
		spotsLeft: 3,
		dogs: DOGS,
		alternatives: [],
		bookAction: bookAction as unknown as Props["bookAction"],
		...over,
	};
	return { bookAction, ...render(<BookingPanel {...props} />) };
}

describe("BookingPanel, open", () => {
	it("lists each live dog as a checkbox with breed and age inside a fieldset with a legend", () => {
		renderPanel();
		const group = screen.getByRole("group", { name: "Which dogs are coming?" });
		expect(group).toBeInTheDocument();
		expect(screen.getByRole("checkbox", { name: /Biscuit/ })).not.toBeChecked();
		expect(screen.getByText("Beagle, 6 years")).toBeInTheDocument();
		expect(screen.getByRole("checkbox", { name: /Juniper/ })).toHaveAttribute("name", "dog");
		expect(screen.getByRole("checkbox", { name: /Juniper/ })).toHaveAttribute("value", "d2");
	});

	it("starts with the static hint, described by the live region", () => {
		renderPanel();
		expect(screen.getByText("3 spots left. Choose the dogs who are coming.")).toBeInTheDocument();
		expect(screen.getByRole("group")).toHaveAttribute("aria-describedby", "booking-hint");
		expect(document.getElementById("booking-hint")).toHaveAttribute("aria-live", "polite");
	});

	it("updates the hint as dogs are ticked", async () => {
		renderPanel();
		await userEvent.click(screen.getByRole("checkbox", { name: /Biscuit/ }));
		expect(screen.getByText("1 spot of 3 will be used. 2 left after your booking.")).toBeInTheDocument();
		await userEvent.click(screen.getByRole("checkbox", { name: /Juniper/ }));
		expect(screen.getByText("2 spots of 3 will be used. 1 left after your booking.")).toBeInTheDocument();
		await userEvent.click(screen.getByRole("checkbox", { name: /Biscuit/ }));
		expect(screen.getByText("1 spot of 3 will be used. 2 left after your booking.")).toBeInTheDocument();
	});

	it("warns and offers See other sessions when more dogs are ticked than there are spots", async () => {
		renderPanel({ spotsLeft: 1 });
		await userEvent.click(screen.getByRole("checkbox", { name: /Biscuit/ }));
		await userEvent.click(screen.getByRole("checkbox", { name: /Juniper/ }));
		expect(screen.getByText("Not enough spots for 2 dogs.")).toBeInTheDocument();
		expect(screen.getByRole("link", { name: "See other sessions" })).toHaveAttribute("href", "/timetable?class=puppy-flow");
	});

	it("disables a dog already in the session with its reason, and leaves it out of the count", () => {
		renderPanel({ dogs: [dog("d1", "Biscuit", { alreadyBooked: true }), dog("d2", "Juniper")] });
		expect(screen.getByRole("checkbox", { name: /Biscuit/ })).toBeDisabled();
		expect(screen.getByText("Already booked in this session")).toBeInTheDocument();
		expect(screen.getByRole("checkbox", { name: /Juniper/ })).toBeEnabled();
	});

	it("adds the You join in alert for Doga only", () => {
		const { unmount } = renderPanel({ ownerAttends: true, className: "Doga" });
		expect(screen.getByText("You join in.")).toBeInTheDocument();
		expect(screen.getByText("Doga is for dog and owner together. Bring a mat or borrow one of ours.")).toBeInTheDocument();
		unmount();
		renderPanel();
		expect(screen.queryByText("You join in.")).not.toBeInTheDocument();
	});

	it("has Confirm booking and a Cancel link back to the timetable", () => {
		renderPanel();
		expect(screen.getByRole("button", { name: "Confirm booking" })).toHaveAttribute("type", "submit");
		expect(screen.getByRole("link", { name: "Cancel" })).toHaveAttribute("href", "/timetable");
	});

	it("submits the ticked dogs to the action", async () => {
		const { bookAction } = renderPanel();
		await userEvent.click(screen.getByRole("checkbox", { name: /Juniper/ }));
		await userEvent.click(screen.getByRole("button", { name: "Confirm booking" }));
		expect(bookAction).toHaveBeenCalledTimes(1);
		const formData = (bookAction.mock.calls[0] as unknown as [unknown, FormData])[1];
		expect(formData.getAll("dog")).toEqual(["d2"]);
	});

	it("shows the refusal's alert, focuses it and keeps the selection", async () => {
		const problem: BookingProblemPayload = { problem: { kind: "too-many", requested: 2, spotsLeft: 1 }, selected: ["d1", "d2"] };
		const bookAction = vi.fn(async () => errPayload("We cannot book 2 dogs.", problem, "CONFLICT"));
		renderPanel({ spotsLeft: 1, bookAction: bookAction as unknown as Props["bookAction"] });
		await userEvent.click(screen.getByRole("checkbox", { name: /Biscuit/ }));
		await userEvent.click(screen.getByRole("checkbox", { name: /Juniper/ }));
		await userEvent.click(screen.getByRole("button", { name: "Confirm booking" }));
		const alert = (await screen.findByText("We cannot book 2 dogs.")).closest("[tabindex]");
		expect(alert).toHaveFocus();
		expect(
			screen.getByText("There is only 1 spot left. Remove 1 dog from your selection or choose another session."),
		).toBeInTheDocument();
		expect(screen.getByRole("checkbox", { name: /Biscuit/ })).toBeChecked();
		expect(screen.getByRole("checkbox", { name: /Juniper/ })).toBeChecked();
	});

	it("shows a no-dogs refusal as an error", async () => {
		const bookAction = vi.fn(async () =>
			errPayload(
				"Choose at least one dog.",
				{ problem: { kind: "no-dogs" }, selected: [] } satisfies BookingProblemPayload,
				"VALIDATION",
			),
		);
		renderPanel({ bookAction: bookAction as unknown as Props["bookAction"] });
		await userEvent.click(screen.getByRole("button", { name: "Confirm booking" }));
		expect(await screen.findByText("Choose at least one dog.")).toBeInTheDocument();
		expect(screen.getByText("Select the dogs who are coming to this session.")).toBeInTheDocument();
	});

	it("shows a plain error's message, and a sign-in link when the demo expired, keeping the form", async () => {
		const bookAction = vi.fn(async () => err("Your demo has ended.", "EXPIRED"));
		renderPanel({ bookAction: bookAction as unknown as Props["bookAction"] });
		await userEvent.click(screen.getByRole("button", { name: "Confirm booking" }));
		expect(await screen.findByText("Your demo has ended.")).toBeInTheDocument();
		expect(screen.getByRole("link", { name: "Create a new demo account" })).toHaveAttribute("href", "/sign-in");
		expect(screen.getByRole("button", { name: "Confirm booking" })).toBeInTheDocument();
	});

	it("switches to the started state when the action says the session started", async () => {
		const bookAction = vi.fn(async () =>
			errPayload(
				"This session has already started.",
				{ problem: { kind: "started" }, selected: ["d1"] } satisfies BookingProblemPayload,
				"CONFLICT",
			),
		);
		renderPanel({ bookAction: bookAction as unknown as Props["bookAction"] });
		await userEvent.click(screen.getByRole("button", { name: "Confirm booking" }));
		expect(await screen.findByText("Choose a later session from the timetable.")).toBeInTheDocument();
		expect(screen.queryByRole("button", { name: "Confirm booking" })).not.toBeInTheDocument();
	});
});

describe("BookingPanel, joining the waitlist", () => {
	const refused = (problem: BookingProblemPayload["problem"], message: string) =>
		vi.fn(async () => errPayload(message, { problem, selected: ["d1"] } satisfies BookingProblemPayload, "CONFLICT"));
	const actions = (join: unknown, book: unknown = vi.fn()) => ({
		joinAction: join as Props["joinAction"],
		bookAction: book as Props["bookAction"],
	});

	function element(over: Partial<Props>) {
		return (
			<BookingPanel
				status="full"
				classSlug="puppy-flow"
				className="Puppy Flow"
				ownerAttends={false}
				spotsLeft={0}
				dogs={DOGS}
				alternatives={[]}
				bookAction={vi.fn() as unknown as Props["bookAction"]}
				{...over}
			/>
		);
	}

	it("submits the ticked dogs to the join action", async () => {
		const join = refused({ kind: "unbookable" }, "x");
		render(element(actions(join)));
		await userEvent.click(screen.getByRole("checkbox", { name: /Juniper/ }));
		await userEvent.click(screen.getByRole("button", { name: "Join waitlist" }));
		const data = (join.mock.calls[0] as unknown as [unknown, FormData])[1];
		expect(data.getAll("dog")).toEqual(["d2"]);
	});

	it("swaps to the booking form when a spot has opened, keeping the ticks and focusing the message", async () => {
		// The refusal and the re-rendered page arrive together, so the page's new state is applied while the action is pending.
		let answer!: () => void;
		const join = vi.fn(
			() =>
				new Promise((resolve) => {
					const payload = { problem: { kind: "spots-open" }, selected: ["d1"] } satisfies BookingProblemPayload;
					answer = () => resolve(errPayload("A spot is available. You can book now.", payload, "CONFLICT"));
				}),
		);
		const over = actions(join);
		const { rerender } = render(element(over));
		await userEvent.click(screen.getByRole("checkbox", { name: /Biscuit/ }));
		await userEvent.click(screen.getByRole("button", { name: "Join waitlist" }));

		rerender(element({ ...over, status: "open", spotsLeft: 1 }));
		await act(async () => answer());

		const message = await screen.findByText("A spot is available. You can book now.");
		expect(message.closest("[tabindex]")).toHaveFocus();
		expect(screen.getByRole("button", { name: "Confirm booking" })).toBeInTheDocument();
		expect(screen.getByRole("checkbox", { name: /Biscuit/ })).toBeChecked();
	});

	it("swaps to the join form when the session filled before booking, keeping the ticks", async () => {
		const over = actions(vi.fn(), refused({ kind: "full" }, "This session is full."));
		render(element({ ...over, status: "open", spotsLeft: 1 }));
		await userEvent.click(screen.getByRole("checkbox", { name: /Biscuit/ }));
		await userEvent.click(screen.getByRole("button", { name: "Confirm booking" }));

		expect(await screen.findByRole("button", { name: "Join waitlist" })).toBeInTheDocument();
		expect(screen.getByRole("checkbox", { name: /Biscuit/ })).toBeChecked();
		expect(screen.getByText("This session is full.").closest("[tabindex]")).toHaveFocus();
	});

	it("says no other spots are free, as information, to an owner with a held spot, and keeps the focus on it", async () => {
		const over = actions(vi.fn(), refused({ kind: "full" }, "This session is full."));
		render(element({ ...over, status: "open", spotsLeft: 1, hasHold: true }));
		await userEvent.click(screen.getByRole("checkbox", { name: /Biscuit/ }));
		await userEvent.click(screen.getByRole("button", { name: "Confirm booking" }));

		const banner = (await screen.findByText("No other spots are free.")).closest("[tabindex]");
		expect(banner).toHaveFocus();
		expect(banner).toHaveClass("border-info");
		expect(banner).not.toHaveClass("border-danger");
		expect(screen.queryByText("This session is full.")).not.toBeInTheDocument();
		expect(screen.getByRole("button", { name: "Join waitlist" })).toBeInTheDocument();
	});

	it("says nothing about there being no spots left to an owner with a held spot", () => {
		render(element({ hasHold: true }));
		expect(screen.getByText("No other spots are free.")).toBeInTheDocument();
		expect(screen.queryByText(/There are no spots left/)).not.toBeInTheDocument();
		expect(screen.queryByText(/Another time may suit you/)).not.toBeInTheDocument();
	});

	it("keeps the full banner an error, with its body, without a held spot", () => {
		render(element({}));
		expect(screen.getByText("There are no spots left. Another time may suit you.")).toBeInTheDocument();
		expect(screen.getByText("This session is full.").closest("[tabindex]")).toHaveClass("border-danger");
		expect(screen.queryByText("No other spots are free.")).not.toBeInTheDocument();
	});

	it("shows a join failure with the form, focused, keeping the selection", async () => {
		const join = vi.fn(async () => err("We could not add your dogs to the waitlist. Try again in a moment.", "SERVER"));
		render(element(actions(join)));
		await userEvent.click(screen.getByRole("checkbox", { name: /Biscuit/ }));
		await userEvent.click(screen.getByRole("button", { name: "Join waitlist" }));
		const message = await screen.findByText("We could not add your dogs to the waitlist. Try again in a moment.");
		expect(message.closest("[tabindex]")).toHaveFocus();
		expect(screen.getByRole("checkbox", { name: /Biscuit/ })).toBeChecked();
	});
});

describe("BookingPanel, other states", () => {
	it("started: info alert with View timetable and no form", () => {
		renderPanel({ status: "started" });
		expect(screen.getByText("This session has already started.")).toBeInTheDocument();
		expect(screen.getByText("Choose a later session from the timetable.")).toBeInTheDocument();
		expect(screen.getByRole("link", { name: "View timetable" })).toHaveAttribute("href", "/timetable");
		expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
	});

	it("no dogs: Add a dog first with a link to add one", () => {
		renderPanel({ status: "no-dogs", dogs: [] });
		expect(screen.getByText("Add a dog first")).toBeInTheDocument();
		expect(screen.getByText("You need at least one dog on your account to make a booking.")).toBeInTheDocument();
		expect(screen.getByRole("link", { name: "Add a dog" })).toHaveAttribute("href", "/dogs/new");
	});

	it("full: error alert, and the alternatives each with a Book link", () => {
		renderPanel({
			status: "full",
			spotsLeft: 0,
			alternatives: [
				{ id: "s2", label: "Mon 21 Dec, 09:30", context: "Puppy Flow, Mon 21 Dec at 09:30" },
				{ id: "s3", label: "Wed 23 Dec, 09:30", context: "Puppy Flow, Wed 23 Dec at 09:30" },
			],
		});
		expect(screen.getByText("This session is full.")).toBeInTheDocument();
		expect(screen.getByText("There are no spots left. Another time may suit you.")).toBeInTheDocument();
		expect(screen.getByRole("heading", { name: "Other Puppy Flow sessions" })).toBeInTheDocument();
		const links = screen.getAllByRole("link", { name: /^Book/ });
		expect(links.map((l) => l.getAttribute("href"))).toEqual(["/book/s2", "/book/s3"]);
		expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
	});

	it("full with no alternatives: no Other sessions block", () => {
		renderPanel({ status: "full", spotsLeft: 0, alternatives: [] });
		expect(screen.getByText("This session is full.")).toBeInTheDocument();
		expect(screen.queryByText(/Other .* sessions/)).not.toBeInTheDocument();
	});
});
