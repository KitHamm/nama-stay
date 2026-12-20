import { act, fireEvent, render, screen } from "@testing-library/react";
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

// A controllable (min-width: 64rem) media query: `widen` flips it and notifies listeners.
function stubWideQuery() {
	const listeners = new Set<() => void>();
	const query = {
		matches: false,
		addEventListener: vi.fn((_: string, fn: () => void) => listeners.add(fn)),
		removeEventListener: vi.fn((_: string, fn: () => void) => listeners.delete(fn)),
	};
	window.matchMedia = vi.fn(() => query) as unknown as typeof window.matchMedia;
	return {
		query,
		widen(matches: boolean) {
			query.matches = matches;
			listeners.forEach((fn) => fn());
		},
	};
}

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

	it("closes an open drawer when the window grows past lg", async () => {
		const media = stubWideQuery();
		const { dialog, button } = setup();
		await userEvent.click(button);
		act(() => media.widen(true));
		expect(dialog).not.toHaveAttribute("open");
	});

	it("stays open when the query changes but is not wide", async () => {
		const media = stubWideQuery();
		const { dialog, button } = setup();
		await userEvent.click(button);
		act(() => media.widen(false));
		expect(dialog).toHaveAttribute("open");
	});

	it("does not throw when widening with the drawer already closed", () => {
		const media = stubWideQuery();
		setup();
		expect(() => act(() => media.widen(true))).not.toThrow();
	});

	it("stops listening on unmount", () => {
		const media = stubWideQuery();
		const view = render(<MobileMenu>x</MobileMenu>);
		view.unmount();
		expect(media.query.removeEventListener).toHaveBeenCalledWith("change", expect.any(Function));
	});

	describe("with wide", () => {
		it("keeps the menu button visible above lg, unlike the default", () => {
			render(
				<MobileMenu wide>
					<a href="/x">X</a>
				</MobileMenu>,
			);
			expect(screen.getByRole("button", { name: "Open menu" }).className).not.toContain("lg:hidden");
		});

		it("hides the menu button from lg by default", () => {
			setup();
			expect(screen.getByRole("button", { name: "Open menu" }).className).toContain("lg:hidden");
		});

		it("does not close an open drawer when the window grows past lg", async () => {
			const media = stubWideQuery();
			render(
				<MobileMenu wide>
					<a href="/x">X</a>
				</MobileMenu>,
			);
			await userEvent.click(screen.getByRole("button", { name: "Open menu" }));
			act(() => media.widen(true));
			expect(document.querySelector("dialog")).toHaveAttribute("open");
		});
	});
});
