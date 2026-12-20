import { render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { isLeavingLinkClick, useUnsavedChangesGuard } from "@/lib/site/unsaved-changes";

const HERE = `${window.location.origin}/dogs/new`;

function clickOn(href: string, init: MouseEventInit = {}, attrs: Record<string, string> = {}) {
	const anchor = document.createElement("a");
	anchor.setAttribute("href", href);
	for (const [key, value] of Object.entries(attrs)) anchor.setAttribute(key, value);
	document.body.append(anchor);
	const event = new MouseEvent("click", { bubbles: true, cancelable: true, button: 0, ...init });
	Object.defineProperty(event, "target", { value: anchor });
	return { event, anchor };
}

describe("isLeavingLinkClick", () => {
	afterEach(() => {
		document.body.innerHTML = "";
		window.history.pushState({}, "", "/");
	});

	it("is true for a plain click on a same-site link to another page", () => {
		expect(isLeavingLinkClick(clickOn("/dogs").event, HERE)).toBe(true);
	});

	it("is true for the same path with a different query", () => {
		expect(isLeavingLinkClick(clickOn("/dogs/new?x=1").event, HERE)).toBe(true);
	});

	it("is false for a link to this page or an in-page hash link", () => {
		window.history.pushState({}, "", "/dogs/new");
		expect(isLeavingLinkClick(clickOn("#dog-name").event, HERE)).toBe(false);
		expect(isLeavingLinkClick(clickOn("/dogs/new").event, HERE)).toBe(false);
	});

	it("is false for other origins, new tabs, downloads and modified or non-left clicks", () => {
		expect(isLeavingLinkClick(clickOn("https://example.com/").event, HERE)).toBe(false);
		expect(isLeavingLinkClick(clickOn("/dogs", {}, { target: "_blank" }).event, HERE)).toBe(false);
		expect(isLeavingLinkClick(clickOn("/dogs", {}, { download: "" }).event, HERE)).toBe(false);
		for (const init of [{ metaKey: true }, { ctrlKey: true }, { shiftKey: true }, { altKey: true }, { button: 1 }]) {
			expect(isLeavingLinkClick(clickOn("/dogs", init).event, HERE)).toBe(false);
		}
	});

	it("is false for an already-prevented click and for clicks outside any link", () => {
		const prevented = clickOn("/dogs").event;
		prevented.preventDefault();
		expect(isLeavingLinkClick(prevented, HERE)).toBe(false);
		const plain = new MouseEvent("click", { bubbles: true, button: 0 });
		expect(isLeavingLinkClick(plain, HERE)).toBe(false);
	});
});

function Guard({ dirty }: { dirty: boolean }) {
	useUnsavedChangesGuard(dirty, "Leave?");
	return null;
}

describe("useUnsavedChangesGuard", () => {
	afterEach(() => {
		document.body.innerHTML = "";
		vi.restoreAllMocks();
	});

	it("does nothing while the form is clean", () => {
		const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
		render(<Guard dirty={false} />);
		const event = new Event("beforeunload", { cancelable: true });
		window.dispatchEvent(event);
		expect(event.defaultPrevented).toBe(false);
		const { event: click, anchor } = clickOn("/dogs");
		anchor.dispatchEvent(click);
		expect(confirm).not.toHaveBeenCalled();
		expect(click.defaultPrevented).toBe(false);
	});

	it("asks before a reload or closed tab while dirty", () => {
		render(<Guard dirty />);
		const event = new Event("beforeunload", { cancelable: true });
		window.dispatchEvent(event);
		expect(event.defaultPrevented).toBe(true);
	});

	it("cancels a link click when the visitor declines", () => {
		const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
		render(<Guard dirty />);
		const { event, anchor } = clickOn("/dogs");
		anchor.dispatchEvent(event);
		expect(confirm).toHaveBeenCalledWith("Leave?");
		expect(event.defaultPrevented).toBe(true);
	});

	it("lets the click through and doesn't ask again at unload when the visitor agrees", () => {
		vi.spyOn(window, "confirm").mockReturnValue(true);
		render(<Guard dirty />);
		const { event, anchor } = clickOn("/dogs");
		anchor.dispatchEvent(event);
		expect(event.defaultPrevented).toBe(false);
		const unload = new Event("beforeunload", { cancelable: true });
		window.dispatchEvent(unload);
		expect(unload.defaultPrevented).toBe(false);
	});

	it("doesn't ask for a link that stays on the page", () => {
		const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
		render(<Guard dirty />);
		const { event, anchor } = clickOn("#dog-name");
		anchor.dispatchEvent(event);
		expect(confirm).not.toHaveBeenCalled();
	});

	it("removes its listeners on unmount", () => {
		const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
		const { unmount } = render(<Guard dirty />);
		unmount();
		const unload = new Event("beforeunload", { cancelable: true });
		window.dispatchEvent(unload);
		expect(unload.defaultPrevented).toBe(false);
		const { event, anchor } = clickOn("/dogs");
		anchor.dispatchEvent(event);
		expect(confirm).not.toHaveBeenCalled();
	});
});
