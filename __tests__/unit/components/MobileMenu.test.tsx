import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/image", () => ({ default: ({ alt }: { alt: string }) => <span role="img" aria-label={alt} /> }));

const { MobileMenu } = await import("@/components/MobileMenu");

// jsdom has no showModal/close: stand-ins that toggle `open` and fire the close event as a browser does.
beforeEach(() => {
	HTMLDialogElement.prototype.showModal = vi.fn(function (this: HTMLDialogElement) {
		this.setAttribute("open", "");
	});
	HTMLDialogElement.prototype.close = vi.fn(function (this: HTMLDialogElement) {
		this.removeAttribute("open");
		this.dispatchEvent(new Event("close"));
	});
});
afterEach(() => vi.restoreAllMocks());

function setup() {
	render(
		<MobileMenu>
			<a href="/classes">Classes</a>
		</MobileMenu>,
	);
	return { dialog: document.querySelector("dialog") as HTMLDialogElement, button: screen.getByRole("button", { name: "Open menu" }) };
}

describe("MobileMenu", () => {
	it("opens the dialog from the menu button", async () => {
		const { dialog, button } = setup();
		await userEvent.click(button);
		expect(dialog).toHaveAttribute("open");
		expect(HTMLDialogElement.prototype.showModal).toHaveBeenCalled();
	});

	it("closes with the close button and returns focus to the menu button", async () => {
		const { dialog, button } = setup();
		await userEvent.click(button);
		await userEvent.click(screen.getByRole("button", { name: "Close menu", hidden: true }));
		expect(dialog).not.toHaveAttribute("open");
		expect(button).toHaveFocus();
	});

	it("closes when a link inside is clicked", async () => {
		const { dialog, button } = setup();
		await userEvent.click(button);
		const link = screen.getByText("Classes");
		link.addEventListener("click", (e) => e.preventDefault());
		await userEvent.click(link);
		expect(dialog).not.toHaveAttribute("open");
		expect(button).toHaveFocus();
	});

	it("closes on a backdrop click (the dialog itself)", async () => {
		const { dialog, button } = setup();
		await userEvent.click(button);
		fireEvent.click(dialog);
		expect(dialog).not.toHaveAttribute("open");
	});

	it("stays open when non-link content is clicked", async () => {
		const { dialog, button } = setup();
		await userEvent.click(button);
		fireEvent.click(screen.getByRole("button", { name: "Close menu", hidden: true }).parentElement as HTMLElement);
		expect(dialog).toHaveAttribute("open");
	});
});
