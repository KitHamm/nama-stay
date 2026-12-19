import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";

// jsdom has no modal dialog support: stand in for showModal and close, firing the close event as a browser does.
const showModal = vi.fn(function (this: HTMLDialogElement) {
	this.setAttribute("open", "");
});
const close = vi.fn(function (this: HTMLDialogElement) {
	this.removeAttribute("open");
	this.dispatchEvent(new Event("close"));
});

function renderDialog(onConfirm = vi.fn()) {
	render(
		<ConfirmDialog
			triggerLabel="Remove dog"
			title="Remove Biscuit?"
			confirmLabel="Remove dog"
			cancelLabel="Keep dog"
			onConfirm={onConfirm}
		>
			Upcoming bookings for this dog will be cancelled. Past bookings stay in your history.
		</ConfirmDialog>,
	);
	return onConfirm;
}

describe("ConfirmDialog", () => {
	beforeEach(() => {
		HTMLDialogElement.prototype.showModal = showModal;
		HTMLDialogElement.prototype.close = close;
		vi.clearAllMocks();
	});
	afterEach(() => {
		vi.restoreAllMocks();
	});

	it("starts closed, with the trigger announcing a dialog", () => {
		renderDialog();
		expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
		expect(screen.getByRole("button", { name: "Remove dog" })).toHaveAttribute("aria-haspopup", "dialog");
		expect(showModal).not.toHaveBeenCalled();
	});

	it("opens as a modal with its title, text and both buttons", async () => {
		renderDialog();
		await userEvent.click(screen.getByRole("button", { name: "Remove dog" }));
		expect(showModal).toHaveBeenCalledTimes(1);
		const dialog = screen.getByRole("dialog", { name: "Remove Biscuit?" });
		expect(dialog).toHaveTextContent("Upcoming bookings for this dog will be cancelled. Past bookings stay in your history.");
		expect(screen.getByRole("button", { name: "Keep dog" })).toBeInTheDocument();
	});

	it("puts Keep dog before the destructive button in the DOM so focus starts on the safe choice", async () => {
		renderDialog();
		await userEvent.click(screen.getByRole("button", { name: "Remove dog" }));
		const dialog = screen.getByRole("dialog");
		const buttons = Array.from(dialog.querySelectorAll("button")).map((b) => b.textContent);
		expect(buttons).toEqual(["Keep dog", "Remove dog"]);
	});

	it("Keep dog closes the dialog without confirming, and focus returns to the trigger", async () => {
		const onConfirm = renderDialog();
		const trigger = screen.getByRole("button", { name: "Remove dog" });
		await userEvent.click(trigger);
		await userEvent.click(screen.getByRole("button", { name: "Keep dog" }));
		expect(close).toHaveBeenCalledTimes(1);
		expect(onConfirm).not.toHaveBeenCalled();
		expect(trigger).toHaveFocus();
	});

	it("Escape (the cancel event) keeps the dog: nothing is confirmed", async () => {
		const onConfirm = renderDialog();
		const trigger = screen.getByRole("button", { name: "Remove dog" });
		await userEvent.click(trigger);
		const dialog = screen.getByRole("dialog") as HTMLDialogElement;
		// A browser fires cancel on Escape, then closes the dialog.
		fireEvent(dialog, new Event("cancel", { cancelable: true }));
		dialog.close();
		expect(onConfirm).not.toHaveBeenCalled();
		expect(trigger).toHaveFocus();
	});

	it("the confirm button closes the dialog and calls onConfirm once", async () => {
		const onConfirm = renderDialog();
		await userEvent.click(screen.getByRole("button", { name: "Remove dog" }));
		const dialog = screen.getByRole("dialog");
		const buttons = dialog.querySelectorAll("button");
		await userEvent.click(buttons[1]);
		expect(close).toHaveBeenCalledTimes(1);
		expect(onConfirm).toHaveBeenCalledTimes(1);
	});

	it("a click on the backdrop closes without confirming, a click inside does not close", async () => {
		const onConfirm = renderDialog();
		await userEvent.click(screen.getByRole("button", { name: "Remove dog" }));
		const dialog = screen.getByRole("dialog");
		fireEvent.click(screen.getByRole("heading", { name: "Remove Biscuit?" }));
		expect(close).not.toHaveBeenCalled();
		fireEvent.click(dialog);
		expect(close).toHaveBeenCalledTimes(1);
		expect(onConfirm).not.toHaveBeenCalled();
	});

	it("shows the trigger as busy and disabled while pending", () => {
		render(
			<ConfirmDialog
				triggerLabel="Removing…"
				triggerPending
				title="Remove Biscuit?"
				confirmLabel="Remove dog"
				cancelLabel="Keep dog"
				onConfirm={vi.fn()}
			>
				Body
			</ConfirmDialog>,
		);
		const trigger = screen.getByRole("button", { name: "Removing…" });
		expect(trigger).toBeDisabled();
		expect(trigger).toHaveAttribute("aria-busy", "true");
	});
});
