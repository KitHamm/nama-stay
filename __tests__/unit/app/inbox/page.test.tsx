import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { requireUserPage, listInboxEmails, findInboxEmail, notFound, markEmailRead, usePathname } = vi.hoisted(() => ({
	usePathname: vi.fn(() => "/inbox/x"),
	requireUserPage: vi.fn(),
	listInboxEmails: vi.fn(),
	findInboxEmail: vi.fn(),
	notFound: vi.fn(() => {
		throw new Error("NOT_FOUND");
	}),
	markEmailRead: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/dal", () => ({ requireUserPage }));
vi.mock("@/lib/dal/inbox", () => ({ listInboxEmails, findInboxEmail }));
vi.mock("@/app/actions/inbox", () => ({ markEmailRead }));
vi.mock("next/navigation", () => ({ notFound, usePathname }));

const { default: InboxPage } = await import("@/app/inbox/page");
const { default: InboxMessagePage, generateMetadata } = await import("@/app/inbox/[id]/page");
const { default: InboxError } = await import("@/app/inbox/error");
const { MarkRead } = await import("@/app/inbox/_components/MarkRead");

const item = (id: string, over: Partial<{ subject: string; unread: boolean }> = {}) => ({
	id,
	subject: `Subject ${id}`,
	sentAt: new Date("2026-12-19T14:05:00Z"),
	unread: false,
	preview: `To Demo dog owner. Line ${id}`,
	...over,
});

const email = (over: Record<string, unknown> = {}) => ({
	id: "m1",
	subject: "Booking confirmed: Doga, Sun 20 Dec at 10:00",
	from: "Nama-Stay <hello@nama-stay.example>",
	to: "Demo dog owner <owner.ab12@nama-stay.demo>",
	sentAt: new Date("2026-12-19T14:05:00Z"),
	paragraphs: ["Hello,", "Biscuit is booked into Doga.", "See you on the mat."],
	signOff: "Nama-Stay (a fictional studio)",
	unread: true,
	...over,
});

const session = (role: "OWNER" | "ADMIN") => ({ user: { role } });

const params = (id: string) => ({ params: Promise.resolve({ id }) }) as never;

describe("/inbox page", () => {
	beforeEach(() => {
		vi.clearAllMocks();
		requireUserPage.mockResolvedValue(session("OWNER"));
	});

	it("gates on a signed-in user with a way back to /inbox", async () => {
		listInboxEmails.mockResolvedValue([]);
		await InboxPage();
		expect(requireUserPage).toHaveBeenCalledWith("/inbox");
	});

	it("shows the info alert, then the list with a New badge only on unread rows, date and preview", async () => {
		listInboxEmails.mockResolvedValue([item("a", { unread: true }), item("b")]);
		render(await InboxPage());
		expect(screen.getByText("Nothing here was really emailed.")).toBeInTheDocument();
		expect(screen.getByText("This inbox shows the messages the real system would have sent.")).toBeInTheDocument();
		const list = screen.getByRole("list", { name: "Messages" });
		const rows = within(list).getAllByRole("listitem");
		expect(rows).toHaveLength(2);
		expect(within(rows[0]).getByText("New")).toBeInTheDocument();
		expect(within(rows[1]).queryByText("New")).not.toBeInTheDocument();
		expect(within(rows[0]).getByRole("link")).toHaveAttribute("href", "/inbox/a");
		expect(within(rows[0]).getByText("19 Dec, 14:05")).toBeInTheDocument();
		expect(within(rows[0]).getByText("To Demo dog owner. Line a")).toBeInTheDocument();
		expect(within(rows[0]).getByText("Subject a")).toBeInTheDocument();
	});

	it("keeps the order the DAL gives (newest first)", async () => {
		listInboxEmails.mockResolvedValue([item("new"), item("old")]);
		render(await InboxPage());
		expect(screen.getAllByRole("link").map((l) => l.getAttribute("href"))).toEqual(["/inbox/new", "/inbox/old"]);
	});

	it("shows the empty state with a View timetable link and no list", async () => {
		listInboxEmails.mockResolvedValue([]);
		render(await InboxPage());
		expect(screen.getByText("No messages yet")).toBeInTheDocument();
		expect(screen.getByText("Booking confirmations, cancellations and contact form messages will appear here.")).toBeInTheDocument();
		expect(screen.getByRole("link", { name: "View timetable" })).toHaveAttribute("href", "/timetable");
		expect(screen.queryByRole("list", { name: "Messages" })).not.toBeInTheDocument();
	});

	it("hides the owner's explanatory copy from an admin but keeps the list", async () => {
		requireUserPage.mockResolvedValue(session("ADMIN"));
		listInboxEmails.mockResolvedValue([item("a")]);
		render(await InboxPage());
		expect(screen.queryByText("Nothing here was really emailed.")).not.toBeInTheDocument();
		expect(screen.queryByText("This inbox shows the messages the real system would have sent.")).not.toBeInTheDocument();
		expect(screen.getByRole("list", { name: "Messages" })).toBeInTheDocument();
	});

	it("shows an admin the empty state title and link without the explanation", async () => {
		requireUserPage.mockResolvedValue(session("ADMIN"));
		listInboxEmails.mockResolvedValue([]);
		render(await InboxPage());
		expect(screen.getByText("No messages yet")).toBeInTheDocument();
		expect(screen.getByRole("link", { name: "View timetable" })).toHaveAttribute("href", "/timetable");
		expect(
			screen.queryByText("Booking confirmations, cancellations and contact form messages will appear here."),
		).not.toBeInTheDocument();
	});
});

describe("inbox error boundary", () => {
	it("shows the error alert without leaking the error, and Try again calls retry", async () => {
		const retry = vi.fn();
		render(<InboxError error={new Error("secret db detail")} retry={retry} />);
		expect(screen.getByText("We could not load this page.")).toBeInTheDocument();
		expect(screen.queryByText(/secret db detail/)).not.toBeInTheDocument();
		await userEvent.click(screen.getByRole("button", { name: "Try again" }));
		expect(retry).toHaveBeenCalledTimes(1);
	});

	it("offers a Back to inbox link on a message page", () => {
		usePathname.mockReturnValue("/inbox/x");
		render(<InboxError error={new Error("x")} retry={vi.fn()} />);
		expect(screen.getByRole("link", { name: "Back to inbox" })).toHaveAttribute("href", "/inbox");
	});

	it("offers only Try again on the inbox list itself", () => {
		usePathname.mockReturnValue("/inbox");
		render(<InboxError error={new Error("x")} retry={vi.fn()} />);
		expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();
		expect(screen.queryByRole("link", { name: "Back to inbox" })).not.toBeInTheDocument();
	});
});

describe("/inbox/[id] page", () => {
	beforeEach(() => {
		vi.clearAllMocks();
		requireUserPage.mockResolvedValue(session("OWNER"));
		markEmailRead.mockResolvedValue({ ok: true });
	});

	it("gates on a signed-in user with the message path as the way back", async () => {
		findInboxEmail.mockResolvedValue(email());
		await InboxMessagePage(params("m1"));
		expect(requireUserPage).toHaveBeenCalledWith("/inbox/m1");
	});

	it("shows the breadcrumb, the Demo only alert and an article labelled by its subject heading", async () => {
		findInboxEmail.mockResolvedValue(email());
		render(await InboxMessagePage(params("m1")));
		expect(screen.getByRole("link", { name: "Back to inbox" })).toHaveAttribute("href", "/inbox");
		expect(screen.getByText("Demo only. This was not sent.")).toBeInTheDocument();
		const article = screen.getByRole("article", { name: "Booking confirmed: Doga, Sun 20 Dec at 10:00" });
		expect(within(article).getByRole("heading", { level: 1 })).toHaveTextContent("Booking confirmed: Doga, Sun 20 Dec at 10:00");
	});

	it("shows From, To, Date, every paragraph and the sign-off", async () => {
		findInboxEmail.mockResolvedValue(email());
		render(await InboxMessagePage(params("m1")));
		const article = screen.getByRole("article");
		expect(within(article).getByText("Nama-Stay <hello@nama-stay.example>")).toBeInTheDocument();
		expect(within(article).getByText("Demo dog owner <owner.ab12@nama-stay.demo>")).toBeInTheDocument();
		expect(within(article).getByText("From")).toBeInTheDocument();
		expect(within(article).getByText("To")).toBeInTheDocument();
		expect(within(article).getByText("Date")).toBeInTheDocument();
		expect(within(article).getByText("19 Dec, 14:05")).toBeInTheDocument();
		for (const text of ["Hello,", "Biscuit is booked into Doga.", "See you on the mat.", "Nama-Stay (a fictional studio)"])
			expect(within(article).getByText(text)).toBeInTheDocument();
	});

	it("renders markup in the body as text", async () => {
		findInboxEmail.mockResolvedValue(email({ paragraphs: ["Hello,", "<b>bold</b> <script>alert(1)</script>"] }));
		const { container } = render(await InboxMessagePage(params("m1")));
		expect(screen.getByText("<b>bold</b> <script>alert(1)</script>")).toBeInTheDocument();
		expect(container.querySelector("b")).toBeNull();
		expect(container.querySelector("script")).toBeNull();
	});

	it("marks an unread message read once after it loads, and does not for a read one", async () => {
		findInboxEmail.mockResolvedValue(email({ unread: true }));
		render(await InboxMessagePage(params("m1")));
		expect(markEmailRead).toHaveBeenCalledTimes(1);
		expect(markEmailRead).toHaveBeenCalledWith("m1");
	});

	it("does not render MarkRead for a read message", async () => {
		findInboxEmail.mockResolvedValue(email({ unread: false }));
		render(await InboxMessagePage(params("m1")));
		expect(markEmailRead).not.toHaveBeenCalled();
	});

	it("never marks read while rendering the server page itself", async () => {
		findInboxEmail.mockResolvedValue(email({ unread: true }));
		await InboxMessagePage(params("m1"));
		expect(markEmailRead).not.toHaveBeenCalled();
	});

	it("is a 404 when the DAL finds nothing", async () => {
		findInboxEmail.mockResolvedValue(null);
		await expect(InboxMessagePage(params("nope"))).rejects.toThrow("NOT_FOUND");
		expect(notFound).toHaveBeenCalled();
	});

	it("titles the page with the subject, or the generic title when missing", async () => {
		findInboxEmail.mockResolvedValue(email());
		expect(await generateMetadata(params("m1"))).toEqual({ title: "Booking confirmed: Doga, Sun 20 Dec at 10:00" });
		findInboxEmail.mockResolvedValue(null);
		expect(await generateMetadata(params("nope"))).toEqual({ title: "Demo inbox" });
	});
});

describe("MarkRead", () => {
	beforeEach(() => vi.clearAllMocks());

	it("shows nothing and calls markEmailRead once after mount", () => {
		markEmailRead.mockResolvedValue({ ok: true });
		const { container } = render(<MarkRead emailId="m9" />);
		expect(container).toBeEmptyDOMElement();
		expect(markEmailRead).toHaveBeenCalledTimes(1);
		expect(markEmailRead).toHaveBeenCalledWith("m9");
	});

	it("shows nothing and does not throw when the write rejects", async () => {
		markEmailRead.mockRejectedValue(new Error("boom"));
		const { container } = render(<MarkRead emailId="m9" />);
		await Promise.resolve();
		expect(container).toBeEmptyDOMElement();
	});
});
