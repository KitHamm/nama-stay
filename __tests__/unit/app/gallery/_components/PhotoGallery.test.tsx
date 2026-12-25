import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createElement, type ImgHTMLAttributes } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { GALLERY_PHOTOS } from "@/lib/content/gallery";

vi.mock("next/image", () => ({
	default: ({ fill, ...props }: ImgHTMLAttributes<HTMLImageElement> & { fill?: boolean }) =>
		createElement("img", { ...props, "data-fill": fill || undefined }),
}));

const { PhotoGallery } = await import("@/app/gallery/_components/PhotoGallery");

// jsdom has no modal dialog support: stand in for showModal and close. showModal moves focus to the first control in the
// dialog, as a browser does. close deliberately gives no focus back, so returning it is the gallery's own work (Safari
// doesn't focus a button on click, so there the browser has nothing to give it back to).
const showModal = vi.fn(function (this: HTMLDialogElement) {
	this.setAttribute("open", "");
	this.querySelector("button")?.focus();
});
const close = vi.fn(function (this: HTMLDialogElement) {
	this.removeAttribute("open");
	this.dispatchEvent(new Event("close"));
});

const photo = (n: number) => GALLERY_PHOTOS[n - 1];
// The photo's button: the one holding its picture, outside the dialog. (jsdom computes the name without the space a
// browser keeps after "View larger:", so it isn't looked up by name; the browser spec checks the name.)
const opener = (n: number) => screen.getByRole("list").querySelectorAll("button")[n - 1] as HTMLButtonElement;
const dialog = () => screen.getByRole("dialog", { name: "Photo viewer" });
const button = (name: "Previous" | "Next" | "Close") => within(dialog()).getByRole("button", { name });
const liveRegion = () => dialog().querySelector('[aria-live="polite"]') as HTMLElement;
const largeImages = () => Array.from(document.querySelectorAll<HTMLImageElement>('img[src*="-large"]'));
const press = (key: string, modifiers: KeyboardEventInit = {}) => fireEvent.keyDown(document.body, { key, ...modifiers });

/** The dialog shows photo n: its picture, its caption and its position. */
function expectShowing(n: number) {
	const shown = within(dialog());
	expect(shown.getByRole("img", { name: photo(n).alt })).toHaveAttribute("src", photo(n).src);
	expect(shown.getByText(photo(n).caption)).toBeInTheDocument();
	expect(shown.getByText(`${n} of 12`)).toBeInTheDocument();
}

async function open(n: number) {
	render(<PhotoGallery photos={GALLERY_PHOTOS} />);
	await userEvent.click(opener(n));
}

describe("PhotoGallery and its lightbox", () => {
	beforeEach(() => {
		HTMLDialogElement.prototype.showModal = showModal;
		HTMLDialogElement.prototype.close = close;
		vi.clearAllMocks();
	});

	describe("opening", () => {
		it("opens as a modal showing the photo, its caption and its position", async () => {
			await open(3);
			expect(showModal).toHaveBeenCalledTimes(1);
			expectShowing(3);
			expect(dialog()).toHaveAccessibleDescription(`3 of 12 ${photo(3).caption}`);
		});

		it.each(["{Enter}", " "])("opens with %j on a focused photo", async (key) => {
			render(<PhotoGallery photos={GALLERY_PHOTOS} />);
			opener(12).focus();
			await userEvent.keyboard(key);
			expectShowing(12);
		});

		it("moves focus into the dialog and announces nothing yet", async () => {
			await open(3);
			expect(dialog().contains(document.activeElement)).toBe(true);
			expect(liveRegion()).toBeEmptyDOMElement();
		});

		it("offers Previous, Next and Close as buttons", async () => {
			await open(1);
			for (const name of ["Previous", "Next", "Close"] as const) expect(button(name)).toHaveAttribute("type", "button");
		});
	});

	describe("moving", () => {
		it("moves one photo with Next and Previous, keeping focus on the button used", async () => {
			await open(3);
			await userEvent.click(button("Next"));
			expectShowing(4);
			expect(button("Next")).toHaveFocus();
			await userEvent.click(button("Previous"));
			await userEvent.click(button("Previous"));
			expectShowing(2);
			expect(button("Previous")).toHaveFocus();
		});

		it("comes round to the first after the last, and to the last before the first", async () => {
			await open(12);
			await userEvent.click(button("Next"));
			expectShowing(1);
			await userEvent.click(button("Previous"));
			expectShowing(12);
		});

		it("goes all the way round with Next", async () => {
			await open(1);
			for (let n = 2; n <= 12; n++) {
				await userEvent.click(button("Next"));
				expectShowing(n);
			}
			await userEvent.click(button("Next"));
			expectShowing(1);
		});

		it("moves one photo with the right and left arrow keys, wrapping at both ends", async () => {
			await open(12);
			press("ArrowRight");
			expectShowing(1);
			press("ArrowLeft");
			expectShowing(12);
			press("ArrowLeft");
			expectShowing(11);
		});

		it.each(["altKey", "ctrlKey", "metaKey", "shiftKey"] as const)("leaves arrow keys with %s to the browser", async (modifier) => {
			await open(5);
			press("ArrowRight", { [modifier]: true });
			press("ArrowLeft", { [modifier]: true });
			expectShowing(5);
			expect(liveRegion()).toBeEmptyDOMElement();
		});

		it("ignores other keys", async () => {
			await open(5);
			for (const key of ["ArrowUp", "ArrowDown", "a", "Tab"]) press(key);
			expectShowing(5);
		});

		it("announces the position and the photo after a move, by button or by key", async () => {
			await open(3);
			await userEvent.click(button("Next"));
			expect(liveRegion()).toHaveTextContent(`Photo 4 of 12. ${photo(4).alt}`);
			press("ArrowLeft");
			expect(liveRegion()).toHaveTextContent(`Photo 3 of 12. ${photo(3).alt}`);
		});
	});

	describe("closing", () => {
		it("does nothing with the arrow keys while it is closed", () => {
			render(<PhotoGallery photos={GALLERY_PHOTOS} />);
			press("ArrowRight");
			press("ArrowLeft");
			expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
			expect(showModal).not.toHaveBeenCalled();
		});

		it("stays closed when an arrow key is pressed after closing", async () => {
			await open(3);
			await userEvent.click(button("Close"));
			press("ArrowRight");
			expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
			expect(showModal).toHaveBeenCalledTimes(1);
		});

		it("closes with Close and puts focus back on the photo that opened it", async () => {
			await open(7);
			await userEvent.click(button("Close"));
			expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
			expect(opener(7)).toHaveFocus();
		});

		it("puts focus back on the opening photo, not the one shown, after moving to others", async () => {
			await open(7);
			await userEvent.click(button("Next"));
			await userEvent.click(button("Next"));
			await userEvent.click(button("Close"));
			expect(opener(7)).toHaveFocus();
		});

		// A browser closes a modal dialog itself on Escape and then fires close.
		it("lets go of the photo when the browser closes the dialog on Escape", async () => {
			await open(4);
			const element = dialog() as HTMLDialogElement;
			fireEvent(element, new Event("cancel", { cancelable: true }));
			element.removeAttribute("open");
			fireEvent(element, new Event("close"));
			expect(element).toBeEmptyDOMElement();
			expect(largeImages()).toHaveLength(0);
			expect(opener(4)).toHaveFocus();
		});

		it("closes on a click on the backdrop", async () => {
			await open(2);
			const element = dialog();
			fireEvent.click(element);
			expect(close).toHaveBeenCalledTimes(1);
			expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
			expect(opener(2)).toHaveFocus();
		});

		// A click event's detail is its click count. A real single click is 1.
		it("closes on a single click on the backdrop", async () => {
			await open(2);
			fireEvent.click(dialog(), { detail: 1 });
			expect(close).toHaveBeenCalledTimes(1);
			expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
			expect(opener(2)).toHaveFocus();
		});

		// The first click of a double-click on a photo opens the dialog, so the later ones can land on its backdrop.
		it.each([2, 3])("stays open on click %i of a multi-click that reaches the backdrop", async (detail) => {
			await open(2);
			fireEvent.click(dialog(), { detail });
			expect(close).not.toHaveBeenCalled();
			expectShowing(2);
		});

		it("still closes on a new single click after ignoring a double-click", async () => {
			await open(2);
			fireEvent.click(dialog(), { detail: 2 });
			fireEvent.click(dialog(), { detail: 1 });
			expect(close).toHaveBeenCalledTimes(1);
			expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
		});

		it("stays open on a click on the panel, the photo or the caption", async () => {
			await open(2);
			const shown = within(dialog());
			fireEvent.click(dialog().firstElementChild as HTMLElement);
			fireEvent.click(shown.getByRole("img", { name: photo(2).alt }));
			fireEvent.click(shown.getByText(photo(2).caption));
			fireEvent.click(shown.getByText("2 of 12"));
			expect(close).not.toHaveBeenCalled();
			expectShowing(2);
		});

		it("opens afresh after closing, with nothing announced", async () => {
			await open(2);
			await userEvent.click(button("Next"));
			await userEvent.click(button("Close"));
			await userEvent.click(opener(9));
			expectShowing(9);
			expect(liveRegion()).toBeEmptyDOMElement();
		});
	});

	describe("loading the large file", () => {
		it("has no large file in the page until a photo opens", () => {
			render(<PhotoGallery photos={GALLERY_PHOTOS} />);
			expect(largeImages()).toHaveLength(0);
		});

		it("asks only for the large file of the photo shown", async () => {
			await open(3);
			expect(largeImages().map((img) => img.getAttribute("src"))).toEqual([photo(3).largeSrc]);
			await userEvent.click(button("Next"));
			expect(largeImages().map((img) => img.getAttribute("src"))).toEqual([photo(4).largeSrc]);
			await userEvent.click(button("Close"));
			expect(largeImages()).toHaveLength(0);
		});

		it("shows the grid version at once and the large one only when it has loaded", async () => {
			await open(3);
			expect(within(dialog()).getByRole("img", { name: photo(3).alt })).toHaveAttribute("src", photo(3).src);
			const [large] = largeImages();
			expect(large).toHaveClass("opacity-0");
			// The same photo again, so screen readers hear it once.
			expect(large).toHaveAttribute("aria-hidden", "true");
			fireEvent.load(large);
			expect(large).toHaveClass("opacity-100");
			expect(large).not.toHaveClass("opacity-0");
		});

		it("hides the next photo's large file until that one has loaded too", async () => {
			await open(3);
			fireEvent.load(largeImages()[0]);
			await userEvent.click(button("Next"));
			expect(largeImages()[0]).toHaveClass("opacity-0");
		});

		it("keeps the grid version, with no message, if the large file fails", async () => {
			await open(3);
			const before = dialog().textContent;
			fireEvent.error(largeImages()[0]);
			expect(largeImages()[0]).toHaveClass("opacity-0");
			expectShowing(3);
			expect(dialog().textContent).toBe(before);
			expect(screen.queryByRole("alert")).not.toBeInTheDocument();
			expect(screen.queryByRole("status")).not.toBeInTheDocument();
		});
	});
});
