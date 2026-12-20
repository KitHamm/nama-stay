import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { getSignedInUser } = vi.hoisted(() => ({ getSignedInUser: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/dal", () => ({ getSignedInUser }));
vi.mock("@/app/actions/contact", () => ({ sendContactMessage: vi.fn() }));

const { default: ContactPage, metadata } = await import("@/app/contact/page");

describe("Contact page", () => {
	beforeEach(() => vi.clearAllMocks());

	it("has the page header and the studio details whether or not anyone is signed in", async () => {
		for (const user of [null, { id: "o", role: "OWNER", email: "o@nama-stay.demo", demoSessionId: "d" }]) {
			getSignedInUser.mockResolvedValue(user);
			const { unmount } = render(await ContactPage());
			expect(screen.getByRole("heading", { level: 1, name: "Write to the studio" })).toBeInTheDocument();
			expect(screen.getByText("Questions about a class, a nervous dog or a very large one. We read everything.")).toBeInTheDocument();
			expect(screen.getByText("The Old Maltings,")).toBeInTheDocument();
			expect(screen.getByText("Harbour Lane")).toBeInTheDocument();
			expect(screen.getByText("Tuesday to Sunday")).toBeInTheDocument();
			expect(screen.getByText("09:00 to 19:00")).toBeInTheDocument();
			expect(screen.getByRole("link", { name: "hello@nama-stay.example" })).toHaveAttribute("href", "mailto:hello@nama-stay.example");
			expect(screen.getByText("01234 567 890 (not in use)")).toBeInTheDocument();
			expect(screen.getByRole("img", { name: /^Image placeholder/ })).toBeInTheDocument();
			unmount();
		}
		expect(metadata).toMatchObject({ title: "Contact" });
	});

	it("shows a signed-out visitor the sign-in prompt and no form", async () => {
		getSignedInUser.mockResolvedValue(null);
		render(await ContactPage());
		expect(screen.getByText("Sign in to use the contact form.")).toBeInTheDocument();
		expect(
			screen.getByText("In this demo, messages go to your demo inbox, which needs a demo session. Signing in is one click."),
		).toBeInTheDocument();
		expect(screen.getByRole("link", { name: "Sign in" })).toHaveAttribute("href", "/sign-in?next=%2Fcontact");
		expect(screen.queryByRole("button", { name: "Send message" })).not.toBeInTheDocument();
		expect(screen.queryByLabelText(/^Message/)).not.toBeInTheDocument();
	});

	it("shows a signed-in visitor the form with their login address, and no sign-in prompt", async () => {
		getSignedInUser.mockResolvedValue({ id: "o", role: "OWNER", email: "o@nama-stay.demo", demoSessionId: "d" });
		render(await ContactPage());
		expect(screen.getByRole("button", { name: "Send message" })).toBeInTheDocument();
		expect(screen.getByLabelText(/^Email address/)).toHaveValue("o@nama-stay.demo");
		expect(screen.queryByText("Sign in to use the contact form.")).not.toBeInTheDocument();
	});

	it.each([null, { id: "o", role: "OWNER", email: "o@nama-stay.demo", demoSessionId: "d" }])(
		"renders one LocalBusiness JSON-LD script, signed in or not (%j)",
		async (user) => {
			getSignedInUser.mockResolvedValue(user);
			const { container } = render(await ContactPage());
			const scripts = container.querySelectorAll('script[type="application/ld+json"]');
			expect(scripts).toHaveLength(1);
			const text = scripts[0].innerHTML;
			expect(text).not.toContain("<");
			expect(JSON.parse(text)).toMatchObject({
				"@type": "LocalBusiness",
				name: "Nama-Stay",
				email: "hello@nama-stay.example",
				telephone: "01234 567 890 (not in use)",
				openingHours: "Tu-Su 09:00-19:00",
				address: { "@type": "PostalAddress", streetAddress: "The Old Maltings, Harbour Lane (fictional)" },
			});
		},
	);
});
