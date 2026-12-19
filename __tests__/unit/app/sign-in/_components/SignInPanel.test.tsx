import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { createDemoAccount, signInWithPassword } = vi.hoisted(() => ({ createDemoAccount: vi.fn(), signInWithPassword: vi.fn() }));
vi.mock("@/app/actions/auth", () => ({ createDemoAccount, signInWithPassword }));
vi.mock("next-auth", () => ({ CredentialsSignin: class CredentialsSignin extends Error {} }));

const { SignInPanel } = await import("@/app/sign-in/_components/SignInPanel");

const credentials = { ownerEmail: "owner.abc@nama-stay.demo", adminEmail: "admin.abc@nama-stay.demo", password: "s3cret-pass" };

describe("SignInPanel", () => {
	beforeEach(() => {
		vi.clearAllMocks();
	});

	it("shows the create button, the divider and the sign-in form", () => {
		render(<SignInPanel notice={null} />);
		expect(screen.getByRole("button", { name: "Create a 24-hour demo account" })).toBeInTheDocument();
		expect(screen.getByText(/or sign in with email and password/)).toBeInTheDocument();
		expect(screen.getByLabelText(/Email address/)).toBeInTheDocument();
		expect(screen.getByLabelText(/Password/)).toBeInTheDocument();
		expect(screen.getByRole("button", { name: "Sign in" })).toBeInTheDocument();
	});

	it("shows a notice when given one", () => {
		render(<SignInPanel notice={{ tone: "warning", title: "Your demo account has expired. Create a new one." }} />);
		expect(screen.getByText("Your demo account has expired. Create a new one.")).toBeInTheDocument();
	});

	it("posts a hidden next field when given one", () => {
		const { container } = render(<SignInPanel notice={null} next="/admin/x" />);
		expect(container.querySelector('input[name="next"]')).toHaveValue("/admin/x");
	});

	it("shows the credentials once after creation, with both emails and the password", async () => {
		createDemoAccount.mockResolvedValue({ ok: true, message: "Demo account created", payload: credentials });
		render(<SignInPanel notice={null} />);
		await userEvent.click(screen.getByRole("button", { name: "Create a 24-hour demo account" }));
		expect(await screen.findByText(credentials.ownerEmail)).toBeInTheDocument();
		expect(screen.getByText(credentials.adminEmail)).toBeInTheDocument();
		expect(screen.getByText(credentials.password)).toBeInTheDocument();
		expect(screen.getByRole("link", { name: /Continue to my account/ })).toHaveAttribute("href", "/account");
		expect(screen.queryByRole("button", { name: "Create a 24-hour demo account" })).not.toBeInTheDocument();
		expect(screen.getByText(/only this once/)).toBeInTheDocument();
	});

	describe("after creating a demo from a booking link", () => {
		async function create(next: string) {
			createDemoAccount.mockResolvedValue({ ok: true, message: "Demo account created", payload: credentials });
			render(<SignInPanel notice={null} next={next} />);
			await userEvent.click(screen.getByRole("button", { name: "Create a 24-hour demo account" }));
			await screen.findByText(credentials.ownerEmail);
		}

		it("continues where you left off, to the booking path", async () => {
			await create("/book?slot=tue-senior&at=2026-12-22T09:30:00.000Z");
			expect(screen.getByRole("link", { name: "Continue where you left off" })).toHaveAttribute(
				"href",
				"/book?slot=tue-senior&at=2026-12-22T09:30:00.000Z",
			);
			expect(screen.queryByRole("link", { name: /Continue to my account/ })).not.toBeInTheDocument();
		});

		it.each([
			["an absolute URL", "https://evil.example/x"],
			["a protocol-relative URL", "//evil.example"],
			["an admin-only path", "/admin/x"],
		])("falls back to Continue to my account for %s", async (_label, next) => {
			await create(next);
			expect(screen.getByRole("link", { name: "Continue to my account" })).toHaveAttribute("href", "/account");
		});
	});

	it("shows the limit message and stays usable", async () => {
		const message =
			"You've created several demo accounts recently. Try again in about 12 minutes, or sign in with one you already have.";
		createDemoAccount.mockResolvedValue({ ok: false, code: "FORBIDDEN", message });
		render(<SignInPanel notice={null} />);
		await userEvent.click(screen.getByRole("button", { name: "Create a 24-hour demo account" }));
		expect(await screen.findByText(message)).toBeInTheDocument();
		expect(screen.getByRole("button", { name: "Create a 24-hour demo account" })).toBeEnabled();
		expect(screen.getByLabelText(/Email address/)).toBeInTheDocument();
	});

	it("shows the studio full message", async () => {
		const message = "The studio is fully booked with demo visitors right now. Try again soon.";
		createDemoAccount.mockResolvedValue({ ok: false, code: "CONFLICT", message });
		render(<SignInPanel notice={null} />);
		await userEvent.click(screen.getByRole("button", { name: "Create a 24-hour demo account" }));
		expect(await screen.findByText(message)).toBeInTheDocument();
	});

	it("shows a pending label while creating", async () => {
		let resolve!: (value: unknown) => void;
		createDemoAccount.mockReturnValue(new Promise((r) => (resolve = r)));
		render(<SignInPanel notice={null} />);
		await userEvent.click(screen.getByRole("button", { name: "Create a 24-hour demo account" }));
		const pending = await screen.findByRole("button", { name: /Creating your demo account/ });
		expect(pending).toBeDisabled();
		resolve({ ok: false, code: "SERVER", message: "Something went wrong. Try again." });
		await waitFor(() => expect(screen.getByRole("button", { name: "Create a 24-hour demo account" })).toBeEnabled());
	});
});

describe("SignInForm", () => {
	beforeEach(() => {
		vi.clearAllMocks();
	});

	it("lists each field error in a focused summary that links to its field", async () => {
		signInWithPassword.mockResolvedValue({
			ok: false,
			code: "VALIDATION",
			message: "Fix the problems with this form.",
			fields: { email: "Enter your email address.", password: "Enter your password." },
		});
		render(<SignInPanel notice={null} />);
		await userEvent.click(screen.getByRole("button", { name: "Sign in" }));
		const summary = await screen.findByText("There are 2 problems with this form.");
		const alert = summary.closest("[tabindex='-1']") as HTMLElement;
		await waitFor(() => expect(alert).toHaveFocus());
		const emailLink = screen.getAllByRole("link", { name: "Enter your email address." })[0];
		expect(emailLink).toHaveAttribute("href", "#sign-in-email");
		await userEvent.click(emailLink);
		expect(screen.getByLabelText(/Email address/)).toHaveFocus();
		expect(screen.getByRole("link", { name: "Enter your password." })).toHaveAttribute("href", "#sign-in-password");
	});

	it("shows the generic failure in an alert, focuses the password field, links them and keeps the email", async () => {
		const message = "That email and password don't match a demo account. Check them, or create a new demo account.";
		signInWithPassword.mockResolvedValue({ ok: false, code: "NOT_AUTHORIZED", message });
		render(<SignInPanel notice={null} />);
		await userEvent.type(screen.getByLabelText(/Email address/), "a@b.co");
		await userEvent.type(screen.getByLabelText(/Password/), "bad");
		await userEvent.click(screen.getByRole("button", { name: "Sign in" }));
		const alert = (await screen.findByText(message)).closest("[role='alert']") as HTMLElement;
		expect(alert).toBeInTheDocument();
		const password = screen.getByLabelText(/Password/);
		await waitFor(() => expect(password).toHaveFocus());
		expect(alert).not.toHaveFocus();
		expect(password).toHaveAttribute("aria-describedby", alert.id);
		expect(screen.getByLabelText(/Email address/)).toHaveValue("a@b.co");
	});

	it("keeps the password field's own error id in aria-describedby when there is no generic failure", async () => {
		signInWithPassword.mockResolvedValue({
			ok: false,
			code: "VALIDATION",
			message: "Fix the problems with this form.",
			fields: { password: "Enter your password." },
		});
		render(<SignInPanel notice={null} />);
		await userEvent.click(screen.getByRole("button", { name: "Sign in" }));
		await screen.findByText("There is 1 problem with this form.");
		const password = screen.getByLabelText(/Password/);
		expect(password.getAttribute("aria-describedby")).toContain("sign-in-password-error");
		expect(password.getAttribute("aria-describedby")).not.toContain("sign-in-error ");
		expect(document.getElementById("sign-in-password-error")).toHaveTextContent("Enter your password.");
	});

	it("shows the throttle message", async () => {
		const message = "Too many attempts, try again in a few minutes.";
		signInWithPassword.mockResolvedValue({ ok: false, code: "FORBIDDEN", message });
		render(<SignInPanel notice={null} />);
		await userEvent.click(screen.getByRole("button", { name: "Sign in" }));
		expect(await screen.findByText(message)).toBeInTheDocument();
	});
});
