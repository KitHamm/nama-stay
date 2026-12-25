import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Dialog } from "@/components/ui/Dialog";

// jsdom has no modal dialog support: stand in for showModal and close, firing the close event as a browser does.
const showModal = vi.fn(function (this: HTMLDialogElement) {
	this.setAttribute("open", "");
});
const close = vi.fn(function (this: HTMLDialogElement) {
	this.removeAttribute("open");
	this.dispatchEvent(new Event("close"));
});

const onClose = vi.fn();
const form = (open: boolean) => (
	<Dialog open={open} onClose={onClose} title="Edit class">
		<input aria-label="Name" />
	</Dialog>
);
const dialog = () => screen.getByRole("dialog", { name: "Edit class" });

describe("Dialog", () => {
	beforeEach(() => {
		HTMLDialogElement.prototype.showModal = showModal;
		HTMLDialogElement.prototype.close = close;
		vi.clearAllMocks();
	});

	it("stays closed while open is false", () => {
		render(form(false));
		expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
		expect(showModal).not.toHaveBeenCalled();
		expect(close).not.toHaveBeenCalled();
	});

	it("opens as a modal and closes as open changes, once each, and can open again", () => {
		const { rerender } = render(form(false));
		rerender(form(true));
		rerender(form(true));
		expect(showModal).toHaveBeenCalledTimes(1);
		expect(dialog()).toBeInTheDocument();
		rerender(form(false));
		expect(close).toHaveBeenCalledTimes(1);
		expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
		rerender(form(true));
		expect(showModal).toHaveBeenCalledTimes(2);
	});

	it("tells its owner when the browser closes it, as on Escape", () => {
		render(form(true));
		const element = dialog();
		element.removeAttribute("open");
		fireEvent(element, new Event("close"));
		expect(onClose).toHaveBeenCalledTimes(1);
	});

	// Unlike the lightbox, a form dialog is not opened by a click that could be doubled onto its backdrop: every click closes.
	it.each([0, 1, 2])("closes on a backdrop click with a click count of %i", (detail) => {
		render(form(true));
		fireEvent.click(dialog(), { detail });
		expect(close).toHaveBeenCalledTimes(1);
		expect(onClose).toHaveBeenCalledTimes(1);
	});

	it("stays open on a click on the title or a field", () => {
		render(form(true));
		fireEvent.click(screen.getByRole("heading", { name: "Edit class" }));
		fireEvent.click(screen.getByRole("textbox", { name: "Name" }));
		expect(close).not.toHaveBeenCalled();
		expect(onClose).not.toHaveBeenCalled();
	});

	it("stays open when a confirm dialog inside it closes, by its button or its backdrop", async () => {
		render(
			<Dialog open onClose={onClose} title="Edit class">
				<ConfirmDialog triggerLabel="Remove" title="Remove it?" confirmLabel="Yes" cancelLabel="Keep" onConfirm={vi.fn()}>
					Body
				</ConfirmDialog>
			</Dialog>,
		);
		await userEvent.click(screen.getByRole("button", { name: "Remove" }));
		await userEvent.click(screen.getByRole("button", { name: "Keep" }));
		await userEvent.click(screen.getByRole("button", { name: "Remove" }));
		fireEvent.click(screen.getByRole("dialog", { name: "Remove it?" }));
		expect(close).toHaveBeenCalledTimes(2);
		expect(onClose).not.toHaveBeenCalled();
		expect(dialog()).toHaveAttribute("open");
	});
});
