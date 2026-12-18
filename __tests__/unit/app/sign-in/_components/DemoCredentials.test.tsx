import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { DemoCredentials } = await import("@/app/sign-in/_components/DemoCredentials");

const credentials = { ownerEmail: "owner.abc@nama-stay.demo", adminEmail: "admin.abc@nama-stay.demo", password: "s3cret-pass" };

// The success banner is a status too; the copy status is the paragraph next to the button.
function copyStatus() {
	const button = screen.getByRole("button", { name: "Copy password" });
	return button.parentElement!.querySelector("[role='status']") as HTMLElement;
}

function fireBeforeUnload() {
	const event = new Event("beforeunload", { cancelable: true });
	window.dispatchEvent(event);
	return event;
}

describe("DemoCredentials", () => {
	let writeText: ReturnType<typeof vi.fn>;
	beforeEach(() => {
		writeText = vi.fn().mockResolvedValue(undefined);
		Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
	});
	afterEach(() => {
		vi.restoreAllMocks();
	});

	it("shows the don't-leave note", () => {
		render(<DemoCredentials credentials={credentials} />);
		expect(screen.getByText(/Don't leave this page until you've saved these/)).toBeInTheDocument();
	});

	it("cancels beforeunload while mounted and stops after unmount", () => {
		const { unmount } = render(<DemoCredentials credentials={credentials} />);
		expect(fireBeforeUnload().defaultPrevented).toBe(true);
		unmount();
		expect(fireBeforeUnload().defaultPrevented).toBe(false);
	});

	it("copies the password and announces it", async () => {
		render(<DemoCredentials credentials={credentials} />);
		expect(copyStatus()).toHaveTextContent("");
		await userEvent.click(screen.getByRole("button", { name: "Copy password" }));
		expect(writeText).toHaveBeenCalledWith(credentials.password);
		await waitFor(() => expect(copyStatus()).toHaveTextContent("Password copied."));
	});

	it("tells the visitor to copy by hand when the clipboard fails", async () => {
		writeText.mockRejectedValue(new Error("denied"));
		render(<DemoCredentials credentials={credentials} />);
		await userEvent.click(screen.getByRole("button", { name: "Copy password" }));
		await waitFor(() => expect(copyStatus()).toHaveTextContent(/Couldn't copy the password/));
	});

	it("tells the visitor to copy by hand when there is no clipboard API", async () => {
		Object.defineProperty(navigator, "clipboard", { value: undefined, configurable: true });
		render(<DemoCredentials credentials={credentials} />);
		fireEvent.click(screen.getByRole("button", { name: "Copy password" }));
		await waitFor(() => expect(copyStatus()).toHaveTextContent(/Couldn't copy the password/));
	});

	it("makes the three values select-all", () => {
		render(<DemoCredentials credentials={credentials} />);
		for (const value of Object.values(credentials)) expect(screen.getByText(value)).toHaveClass("select-all");
	});
});
