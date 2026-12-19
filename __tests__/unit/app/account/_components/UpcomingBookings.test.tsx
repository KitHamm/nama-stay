import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { err } from "@kithamm/action-response";

const { cancelBooking } = vi.hoisted(() => ({ cancelBooking: vi.fn() }));
vi.mock("@/app/actions/bookings", () => ({ cancelBooking }));

const { UpcomingBookings } = await import("@/app/account/_components/UpcomingBookings");

const rows = [
	{
		id: "b1",
		className: "Doga",
		ownerAttends: true,
		when: "Sun 20 Dec, 10:00 to 11:00",
		context: "Doga, Sun 20 Dec at 10:00",
		dogs: [{ id: "d1", name: "Biscuit", avatar: 0 }],
		instructorName: "Ines",
		dialogBody:
			"Doga, Sun 20 Dec at 10:00, for Biscuit. The place will be released. This cannot be undone, but you can book again if spots remain.",
	},
	{
		id: "b2",
		className: "Puppy Flow",
		ownerAttends: false,
		when: "Mon 21 Dec, 09:00 to 09:40",
		context: "Puppy Flow, Mon 21 Dec at 09:00",
		dogs: [{ id: "d1", name: "Biscuit", avatar: 0 }],
		instructorName: "Imogen",
		dialogBody: "Puppy Flow body",
	},
];

describe("UpcomingBookings", () => {
	beforeEach(() => {
		vi.clearAllMocks();
		HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) {
			this.setAttribute("open", "");
		};
		HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) {
			this.removeAttribute("open");
			this.dispatchEvent(new Event("close"));
		};
	});

	it("opens the cancel dialog with the booking's copy", async () => {
		render(<UpcomingBookings bookings={rows} />);
		await userEvent.click(screen.getByRole("button", { name: /^Cancel\s?Doga/ }));
		const dialog = screen.getByRole("dialog", { name: "Cancel this booking?" });
		expect(dialog).toHaveTextContent(rows[0].dialogBody);
		expect(screen.getByRole("button", { name: "Cancel booking" })).toBeInTheDocument();
		expect(screen.getByRole("button", { name: "Keep booking" })).toBeInTheDocument();
	});

	it("Keep booking cancels nothing and returns focus to the row's button", async () => {
		render(<UpcomingBookings bookings={rows} />);
		const trigger = screen.getByRole("button", { name: /^Cancel\s?Doga/ });
		await userEvent.click(trigger);
		await userEvent.click(screen.getByRole("button", { name: "Keep booking" }));
		expect(cancelBooking).not.toHaveBeenCalled();
		expect(trigger).toHaveFocus();
	});

	it("Cancel booking cancels that row's booking only", async () => {
		cancelBooking.mockResolvedValue({ ok: true });
		render(<UpcomingBookings bookings={rows} />);
		await userEvent.click(screen.getByRole("button", { name: /^Cancel\s?Puppy Flow/ }));
		await userEvent.click(screen.getByRole("button", { name: "Cancel booking" }));
		await waitFor(() => expect(cancelBooking).toHaveBeenCalledWith("b2"));
		expect(cancelBooking).toHaveBeenCalledTimes(1);
	});

	it("shows and focuses the action's error", async () => {
		cancelBooking.mockResolvedValue(err("We could not cancel your booking. Try again in a moment.", "SERVER"));
		render(<UpcomingBookings bookings={rows} />);
		await userEvent.click(screen.getAllByRole("button", { name: /^Cancel/ })[0]);
		await userEvent.click(screen.getByRole("button", { name: "Cancel booking" }));
		const text = await screen.findByText("We could not cancel your booking. Try again in a moment.");
		expect(text.closest("[tabindex]")).toHaveFocus();
	});

	it("offers a sign-in link when the demo expired", async () => {
		cancelBooking.mockResolvedValue(err("Your demo has ended.", "EXPIRED"));
		render(<UpcomingBookings bookings={rows} />);
		await userEvent.click(screen.getAllByRole("button", { name: /^Cancel/ })[0]);
		await userEvent.click(screen.getByRole("button", { name: "Cancel booking" }));
		expect(await screen.findByRole("link", { name: "Create a new demo account" })).toHaveAttribute("href", "/sign-in");
	});
});
