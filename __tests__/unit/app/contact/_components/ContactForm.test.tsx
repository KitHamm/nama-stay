import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ContactFormResponse } from "@/lib/contact/contact-form";

const { sendContactMessage } = vi.hoisted(() => ({ sendContactMessage: vi.fn() }));
vi.mock("@/app/actions/contact", () => ({ sendContactMessage }));

const { ContactForm } = await import("@/app/contact/_components/ContactForm");

const asResponse = (value: unknown) => value as ContactFormResponse;
const fieldErrors = (fields: Record<string, string>) =>
	asResponse({ ok: false, message: "Fix the problems with this form.", code: "VALIDATION", fields });
const failure = (message: string, code: string) => asResponse({ ok: false, message, code });

async function fillAndSend(user: ReturnType<typeof userEvent.setup>) {
	await user.type(screen.getByLabelText(/^Your name/), "Ada");
	await user.type(screen.getByLabelText(/^Message/), "A message that is long enough.");
	await user.click(screen.getByRole("button", { name: "Send message" }));
}

describe("ContactForm", () => {
	beforeEach(() => vi.clearAllMocks());

	it("starts with an empty name, the login address prefilled and the hints", () => {
		render(<ContactForm initialEmail="o@nama-stay.demo" />);
		expect(screen.getByLabelText(/^Your name/)).toHaveValue("");
		expect(screen.getByLabelText(/^Email address/)).toHaveValue("o@nama-stay.demo");
		expect(screen.getByLabelText(/^Message/)).toHaveValue("");
		expect(
			screen.getByText("We reply to this address. In this demo, replies appear in the demo inbox. Please do not enter real details."),
		).toBeInTheDocument();
		expect(screen.getByText("At least 10 characters.")).toBeInTheDocument();
		expect(screen.getByRole("button", { name: "Send message" })).toBeEnabled();
	});

	it("lets the visitor edit the prefilled email", async () => {
		const user = userEvent.setup();
		render(<ContactForm initialEmail="o@nama-stay.demo" />);
		const email = screen.getByLabelText(/^Email address/);
		await user.clear(email);
		await user.type(email, "me@example.com");
		expect(email).toHaveValue("me@example.com");
	});

	it("hides the honeypot from sight and assistive tech", () => {
		const { container } = render(<ContactForm initialEmail="" />);
		const input = container.querySelector<HTMLInputElement>('input[name="company_website"]')!;
		expect(input).toHaveAttribute("tabindex", "-1");
		expect(input).toHaveAttribute("autocomplete", "off");
		expect(input.closest('[aria-hidden="true"]')).not.toBeNull();
	});

	it("submits the typed values", async () => {
		sendContactMessage.mockResolvedValue(
			asResponse({ ok: true, message: "Message sent", payload: { name: "Ada", email: "o@nama-stay.demo" } }),
		);
		const user = userEvent.setup();
		render(<ContactForm initialEmail="o@nama-stay.demo" />);
		await fillAndSend(user);
		const data = sendContactMessage.mock.calls[0][1] as FormData;
		expect(data.get("name")).toBe("Ada");
		expect(data.get("email")).toBe("o@nama-stay.demo");
		expect(data.get("message")).toBe("A message that is long enough.");
	});

	it("shows field errors in a focused summary, with each field's error and values kept", async () => {
		sendContactMessage.mockResolvedValue(
			fieldErrors({ name: "Enter your name.", message: "Write a message of at least 10 characters." }),
		);
		const user = userEvent.setup();
		render(<ContactForm initialEmail="o@nama-stay.demo" />);
		await user.type(screen.getByLabelText(/^Message/), "short");
		await user.click(screen.getByRole("button", { name: "Send message" }));
		await waitFor(() => expect(screen.getAllByText("Enter your name.").length).toBeGreaterThan(1));
		expect(screen.getAllByText("Write a message of at least 10 characters.").length).toBeGreaterThan(1);
		expect(screen.getByLabelText(/^Message/)).toHaveValue("short");
		expect(screen.getByLabelText(/^Email address/)).toHaveValue("o@nama-stay.demo");
		const summary = screen.getByRole("alert");
		await waitFor(() => expect(summary.contains(document.activeElement) || summary === document.activeElement).toBe(true));
	});

	it.each([
		["a rate limit", "You have sent several messages in a short time. Try again in 15 minutes.", "FORBIDDEN"],
		["a send failure", "We could not send your message. Nothing was sent. Try again.", "SERVER"],
	])("shows %s in a focused alert and keeps the values", async (_label, message, code) => {
		sendContactMessage.mockResolvedValue(failure(message, code));
		const user = userEvent.setup();
		render(<ContactForm initialEmail="o@nama-stay.demo" />);
		await fillAndSend(user);
		const alert = await screen.findByRole("alert");
		expect(alert).toHaveTextContent(message);
		await waitFor(() => expect(alert).toHaveFocus());
		expect(screen.getByLabelText(/^Your name/)).toHaveValue("Ada");
		expect(screen.getByLabelText(/^Message/)).toHaveValue("A message that is long enough.");
	});

	it("offers a new demo account when the session has expired", async () => {
		sendContactMessage.mockResolvedValue(failure("Your demo has ended.", "EXPIRED"));
		const user = userEvent.setup();
		render(<ContactForm initialEmail="o@nama-stay.demo" />);
		await fillAndSend(user);
		expect(await screen.findByRole("link", { name: "Create a new demo account" })).toHaveAttribute("href", "/sign-in?next=%2Fcontact");
		expect(screen.getByLabelText(/^Your name/)).toHaveValue("Ada");
	});

	it("reads Sending, disabled and busy while the send is pending", async () => {
		let resolve!: (value: ContactFormResponse) => void;
		sendContactMessage.mockReturnValue(new Promise<ContactFormResponse>((r) => (resolve = r)));
		const user = userEvent.setup();
		render(<ContactForm initialEmail="o@nama-stay.demo" />);
		await fillAndSend(user);
		const button = await screen.findByRole("button", { name: "Sending" });
		expect(button).toBeDisabled();
		expect(button).toHaveAttribute("aria-busy", "true");
		resolve(failure("We could not send your message. Nothing was sent. Try again.", "SERVER"));
		await screen.findByRole("button", { name: "Send message" });
	});

	it("replaces the form with a focused success alert and the two buttons", async () => {
		sendContactMessage.mockResolvedValue(
			asResponse({ ok: true, message: "Message sent", payload: { name: "Ada", email: "ada@example.com" } }),
		);
		const user = userEvent.setup();
		render(<ContactForm initialEmail="o@nama-stay.demo" />);
		await fillAndSend(user);
		const alert = await screen.findByRole("status");
		expect(alert).toHaveTextContent("Message sent.");
		expect(alert).toHaveTextContent(
			"Thank you, Ada. We will reply to ada@example.com. In this demo nothing is emailed: your message and our automatic reply are in the demo inbox.",
		);
		await waitFor(() => expect(alert).toHaveFocus());
		expect(screen.getByRole("link", { name: "Back to the studio" })).toHaveAttribute("href", "/");
		expect(screen.getByRole("link", { name: "Open demo inbox" })).toHaveAttribute("href", "/inbox");
		expect(screen.queryByRole("button", { name: "Send message" })).not.toBeInTheDocument();
	});

	describe("Send another message", () => {
		const sent = () => asResponse({ ok: true, message: "Message sent", payload: { name: "Ada", email: "ada@example.com" } });

		it("offers the button on the success screen", async () => {
			sendContactMessage.mockResolvedValue(sent());
			const user = userEvent.setup();
			render(<ContactForm initialEmail="o@nama-stay.demo" />);
			await fillAndSend(user);
			expect(await screen.findByRole("button", { name: "Send another message" })).toBeInTheDocument();
		});

		it("brings back the form with no alert, name and email kept, message empty and focused", async () => {
			sendContactMessage.mockResolvedValue(sent());
			const user = userEvent.setup();
			render(<ContactForm initialEmail="o@nama-stay.demo" />);
			await fillAndSend(user);
			await user.click(await screen.findByRole("button", { name: "Send another message" }));
			expect(screen.queryByRole("status")).not.toBeInTheDocument();
			expect(screen.queryByRole("alert")).not.toBeInTheDocument();
			expect(screen.getByLabelText(/^Your name/)).toHaveValue("Ada");
			expect(screen.getByLabelText(/^Email address/)).toHaveValue("ada@example.com");
			expect(screen.getByLabelText(/^Message/)).toHaveValue("");
			await waitFor(() => expect(screen.getByLabelText(/^Message/)).toHaveFocus());
		});

		it("sends a second message through the action, which can fail on its own", async () => {
			sendContactMessage.mockResolvedValueOnce(sent());
			const user = userEvent.setup();
			render(<ContactForm initialEmail="o@nama-stay.demo" />);
			await fillAndSend(user);
			await user.click(await screen.findByRole("button", { name: "Send another message" }));
			sendContactMessage.mockResolvedValueOnce(failure("We could not send your message. Nothing was sent. Try again.", "SERVER"));
			await user.type(screen.getByLabelText(/^Message/), "A second message, long enough.");
			await user.click(screen.getByRole("button", { name: "Send message" }));
			expect(await screen.findByRole("alert")).toHaveTextContent("We could not send your message.");
			expect(sendContactMessage).toHaveBeenCalledTimes(2);
			const data = sendContactMessage.mock.calls[1][1] as FormData;
			expect(data.get("name")).toBe("Ada");
			expect(data.get("email")).toBe("ada@example.com");
			expect(data.get("message")).toBe("A second message, long enough.");
			expect(screen.getByLabelText(/^Message/)).toHaveValue("A second message, long enough.");
		});

		it("can succeed a second time", async () => {
			sendContactMessage.mockResolvedValue(sent());
			const user = userEvent.setup();
			render(<ContactForm initialEmail="o@nama-stay.demo" />);
			await fillAndSend(user);
			await user.click(await screen.findByRole("button", { name: "Send another message" }));
			await user.type(screen.getByLabelText(/^Message/), "A second message, long enough.");
			await user.click(screen.getByRole("button", { name: "Send message" }));
			expect(await screen.findByRole("status")).toHaveTextContent("Message sent.");
			expect(sendContactMessage).toHaveBeenCalledTimes(2);
		});
	});
});
