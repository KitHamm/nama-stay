import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { err, ok } from "@kithamm/action-response";

const { cancelSession } = vi.hoisted(() => ({ cancelSession: vi.fn() }));
vi.mock("@/app/actions/studio/sessions", () => ({ cancelSession }));

const { CancelSessionButton } = await import("@/app/admin/sessions/[id]/_components/CancelSessionButton");
const { AdminNoticeArea, AdminNoticeProvider, useAdminNotice } = await import("@/app/admin/_components/AdminNotice");
const { AdminSessionLink } = await import("@/app/admin/_components/AdminSessionLink");
const { CancelledSessionNotice } = await import("@/app/admin/sessions/[id]/_components/CancelledSessionNotice");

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

describe("CancelledSessionNotice", () => {
	const WAS_CANCELLED = "This session was cancelled.";

	function Notify({ tone, message }: { tone: "success" | "error"; message: string }) {
		const show = useAdminNotice();
		return <button onClick={() => show(tone, message)}>notify</button>;
	}

	const renderWith = (tone: "success" | "error", message: string) =>
		render(
			<AdminNoticeProvider placed>
				<Notify tone={tone} message={message} />
				<AdminNoticeArea />
				<CancelledSessionNotice />
			</AdminNoticeProvider>,
		);

	it("says the session was cancelled when no notice is showing, as after a reload", () => {
		renderWith("success", "Session cancelled.");
		expect(screen.getByText(WAS_CANCELLED)).toBeInTheDocument();
		expect(screen.queryByText("Session cancelled.")).not.toBeInTheDocument();
	});

	it("is left out while Session cancelled. is showing", async () => {
		renderWith("success", "Session cancelled.");
		await userEvent.click(screen.getByRole("button", { name: "notify" }));
		expect(screen.getAllByText("Session cancelled.").length).toBeGreaterThan(0);
		expect(screen.queryByText(WAS_CANCELLED)).not.toBeInTheDocument();
	});

	it.each([
		["an error", "error", "This session was already cancelled."],
		["a success about something else", "success", "Booking cancelled."],
	] as const)("shows together with %s notice", async (_label, tone, message) => {
		renderWith(tone, message);
		await userEvent.click(screen.getByRole("button", { name: "notify" }));
		expect(screen.getAllByText(message).length).toBeGreaterThan(0);
		expect(screen.getByText(WAS_CANCELLED)).toBeInTheDocument();
	});

	// The page as the action leaves it: the button is gone and the cancelled banner is part of the new render.
	it("leaves only the focused success message once the page re-renders as cancelled", async () => {
		cancelSession.mockResolvedValue(ok("Session cancelled."));
		const page = (cancelled: boolean) => (
			<AdminNoticeProvider placed>
				{cancelled ? null : <CancelSessionButton sessionId="s1" dialogBody={BODY} />}
				<AdminNoticeArea />
				{cancelled ? <CancelledSessionNotice /> : null}
			</AdminNoticeProvider>
		);
		const { rerender } = render(page(false));
		await open();
		await confirm();
		await waitFor(() => expect(banner("Session cancelled.")).toHaveFocus());
		rerender(page(true));
		expect(banner("Session cancelled.")).toHaveFocus();
		expect(screen.queryByText(WAS_CANCELLED)).not.toBeInTheDocument();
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

	it("sinks an upcoming cancelled session, and leaves an upcoming running one raised", () => {
		const { rerender } = render(<AdminSessionLink session={session} past={false} />);
		expect(screen.getByRole("link")).toHaveClass("bg-surface-sunken");
		expect(screen.getByRole("link")).not.toHaveClass("bg-surface-raised");

		rerender(<AdminSessionLink session={{ ...session, cancelled: false }} past={false} />);
		expect(screen.getByRole("link")).toHaveClass("bg-surface-raised");
		expect(screen.getByRole("link")).not.toHaveClass("bg-surface-sunken");
	});

	it("marks it with the muted badge, not the warning tone that means almost full", () => {
		render(<AdminSessionLink session={session} past={false} />);
		const badge = screen.getByText("Cancelled");
		expect(badge).toHaveClass("bg-surface-sunken", "text-ink-muted");
		expect(badge).not.toHaveClass("bg-warning-soft", "text-warning");
	});
});
