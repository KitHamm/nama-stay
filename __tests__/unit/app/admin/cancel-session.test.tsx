import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { err, ok } from "@kithamm/action-response";

const { cancelSession } = vi.hoisted(() => ({ cancelSession: vi.fn() }));
vi.mock("@/app/actions/studio/sessions", () => ({ cancelSession }));

const { CancelSessionButton } = await import("@/app/admin/sessions/[id]/_components/CancelSessionButton");
const { AdminNoticeArea, AdminNoticeProvider } = await import("@/app/admin/_components/AdminNotice");
const { AdminSessionLink } = await import("@/app/admin/_components/AdminSessionLink");

const BODY = "Doga, Sun 20 Dec at 10:00. 5 dogs are booked and 2 are on the waitlist. This cannot be undone.";

// As on the session page: the button sits outside the area the notice is placed in.
const renderButton = () =>
	render(
		<AdminNoticeProvider placed>
			<CancelSessionButton sessionId="s1" dialogBody={BODY} />
			<p>below the header</p>
			<AdminNoticeArea />
		</AdminNoticeProvider>,
	);

const open = () => userEvent.click(screen.getByRole("button", { name: "Cancel session" }));
const confirm = () => userEvent.click(screen.getAllByRole("button", { name: "Cancel session" }).at(-1)!);
const banner = (message: string) =>
	screen
		.getAllByText(message)
		.map((node) => node.closest<HTMLElement>("[tabindex]"))
		.find((node) => node !== null);

describe("CancelSessionButton", () => {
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

	it("asks first, and Keep session closes the dialog without cancelling", async () => {
		renderButton();
		await open();
		expect(screen.getByRole("dialog", { name: "Cancel this session?" })).toHaveTextContent(BODY);
		await userEvent.click(screen.getByRole("button", { name: "Keep session" }));
		expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
		expect(cancelSession).not.toHaveBeenCalled();
	});

	it.each([
		["success", ok("Session cancelled.")],
		["a refusal", err("This session was already cancelled.", "CONFLICT")],
	])("shows %s in the placed notice, with focus on it", async (_label, result) => {
		cancelSession.mockResolvedValue(result);
		renderButton();
		await open();
		await confirm();
		await waitFor(() => expect(cancelSession).toHaveBeenCalledWith("s1"));
		await waitFor(() => expect(banner(result.message)).toHaveFocus());
		expect(screen.getByText("below the header").compareDocumentPosition(banner(result.message)!)).toBe(
			Node.DOCUMENT_POSITION_FOLLOWING,
		);
	});

	it("reads Cancelling… while the action runs", async () => {
		let answer!: () => void;
		cancelSession.mockReturnValue(new Promise((resolve) => (answer = () => resolve(ok("Session cancelled.")))));
		renderButton();
		await open();
		await confirm();
		expect(screen.getByRole("button", { name: "Cancelling…" })).toBeInTheDocument();
		await act(async () => answer());
	});
});

describe("AdminSessionLink, cancelled", () => {
	const session = {
		id: "s1",
		startsAt: new Date("2026-12-25T18:00:00Z"),
		endsAt: new Date("2026-12-25T18:45:00Z"),
		capacity: 8,
		className: "Doga",
		bookedDogs: 8,
		cancelled: true,
	};

	it.each([false, true])("says Cancelled with no count, meter or Full, and still links (past: %s)", (past) => {
		const { container } = render(<AdminSessionLink session={session} past={past} />);
		const link = screen.getByRole("link");
		expect(link).toHaveAttribute("href", "/admin/sessions/s1");
		expect(link).toHaveTextContent("Cancelled");
		expect(link).not.toHaveTextContent("booked");
		expect(screen.queryByText("Full")).not.toBeInTheDocument();
		expect(container.querySelector("progress")).toBeNull();
		expect(screen.queryByText("Past") !== null).toBe(past);
	});
});
