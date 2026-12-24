import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ok } from "@kithamm/action-response";

const { cancelBookingAsStudio } = vi.hoisted(() => ({ cancelBookingAsStudio: vi.fn() }));
vi.mock("@/app/actions/studio/bookings", () => ({ cancelBookingAsStudio }));

const { CancelBookingButton } = await import("@/app/admin/sessions/[id]/_components/CancelBookingButton");
const { AdminNoticeProvider } = await import("@/app/admin/_components/AdminNotice");

const renderButton = () =>
	render(
		<AdminNoticeProvider>
			<CancelBookingButton bookingId="b1" context="Biscuit, Ada" dialogBody="Ada's booking for Biscuit and Juniper." />
		</AdminNoticeProvider>,
	);

describe("CancelBookingButton", () => {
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

	it("names the row for screen readers and asks first", async () => {
		renderButton();
		await userEvent.click(screen.getByRole("button", { name: /^Cancel booking.*Biscuit, Ada$/ }));
		expect(screen.getByRole("dialog", { name: "Cancel this booking?" })).toHaveTextContent("Ada's booking for Biscuit and Juniper.");
		await userEvent.click(screen.getByRole("button", { name: "Keep booking" }));
		expect(cancelBookingAsStudio).not.toHaveBeenCalled();
	});

	it("cancels the booking on confirm and shows the result", async () => {
		cancelBookingAsStudio.mockResolvedValue(ok("Booking cancelled. A spot is held for Biscuit until 16:30."));
		renderButton();
		await userEvent.click(screen.getByRole("button", { name: /Biscuit, Ada$/ }));
		await userEvent.click(screen.getByRole("button", { name: "Cancel booking" }));
		await waitFor(() => expect(cancelBookingAsStudio).toHaveBeenCalledWith("b1"));
		expect((await screen.findAllByText("Booking cancelled. A spot is held for Biscuit until 16:30.")).length).toBeGreaterThan(0);
	});
});
