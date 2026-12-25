import { render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { getSignedInUser, usePathname } = vi.hoisted(() => ({ getSignedInUser: vi.fn(), usePathname: vi.fn() }));
vi.mock("@/lib/dal", () => ({ getSignedInUser }));
vi.mock("next/navigation", () => ({ usePathname }));
vi.mock("next/image", () => ({ default: ({ alt }: { alt: string }) => <span role="img" aria-label={alt} /> }));

const { SiteFooter } = await import("@/components/SiteFooter");

describe("SiteFooter", () => {
	beforeEach(() => {
		vi.clearAllMocks();
		getSignedInUser.mockResolvedValue(null);
		usePathname.mockReturnValue("/");
		vi.stubEnv("SOURCE_CODE_URL", undefined);
	});
	afterEach(() => vi.unstubAllEnvs());

	it("shows the full footer off admin paths", async () => {
		render(await SiteFooter());
		expect(screen.getByRole("heading", { name: "Studio" })).toBeInTheDocument();
		expect(screen.getByRole("heading", { name: "Account" })).toBeInTheDocument();
		expect(screen.getByRole("link", { name: "Sign in" })).toHaveAttribute("href", "/sign-in");
		expect(screen.getByRole("link", { name: "Accessibility" })).toHaveAttribute("href", "/accessibility");
		expect(screen.getByRole("link", { name: "Demo notice" })).toHaveAttribute("href", "/demo-notice");
	});

	it("links the timetable in the Studio column after Classes", async () => {
		render(await SiteFooter());
		const classes = screen.getByRole("link", { name: "Classes" });
		const timetable = screen.getByRole("link", { name: "Timetable" });
		expect(timetable).toHaveAttribute("href", "/timetable");
		expect(classes.compareDocumentPosition(timetable) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
	});

	it.each([null, "OWNER", "ADMIN"] as const)("links Gallery straight after Instructors in the Studio column for %s", async (role) => {
		getSignedInUser.mockResolvedValue(role ? { id: "u", role, demoSessionId: "d" } : null);
		render(await SiteFooter());
		const gallery = screen.getByRole("link", { name: "Gallery" });
		expect(gallery).toHaveAttribute("href", "/gallery");
		const links = screen.getAllByRole("link");
		expect(links.indexOf(gallery)).toBe(links.indexOf(screen.getByRole("link", { name: "Instructors" })) + 1);
	});

	it("shows the compact footer on admin paths", async () => {
		usePathname.mockReturnValue("/admin");
		render(await SiteFooter());
		expect(screen.queryByRole("heading", { name: "Studio" })).not.toBeInTheDocument();
		expect(screen.getByRole("link", { name: "Demo notice" })).toBeInTheDocument();
	});

	it.each(["/admin", "/admin/", "/admin/bookings", "/admin/classes/new"])("shows the compact footer on %s", async (path) => {
		usePathname.mockReturnValue(path);
		render(await SiteFooter());
		expect(screen.queryByRole("heading", { name: "Studio" })).not.toBeInTheDocument();
	});

	it("shows the full footer on look-alike paths", async () => {
		usePathname.mockReturnValue("/administrator");
		render(await SiteFooter());
		expect(screen.getByRole("heading", { name: "Studio" })).toBeInTheDocument();
	});

	it("marks the footer email as not a real address, keeping the mailto link", async () => {
		render(await SiteFooter());
		expect(screen.getByRole("link", { name: "hello@nama-stay.example" })).toHaveAttribute("href", "mailto:hello@nama-stay.example");
		expect(screen.getByText(/\(not a real address\)/)).toBeInTheDocument();
	});

	it("links Contact to /contact in the Studio column after FAQ", async () => {
		render(await SiteFooter());
		const faq = screen.getByRole("link", { name: "FAQ" });
		const contact = screen.getByRole("link", { name: "Contact" });
		expect(contact).toHaveAttribute("href", "/contact");
		expect(faq.compareDocumentPosition(contact) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
	});

	it("has no source link without SOURCE_CODE_URL", async () => {
		render(await SiteFooter());
		expect(screen.queryByRole("link", { name: /source code/i })).not.toBeInTheDocument();
	});

	it("has the source link, with rel noopener, when configured", async () => {
		vi.stubEnv("SOURCE_CODE_URL", "https://github.com/x/y");
		render(await SiteFooter());
		const link = screen.getByRole("link", { name: /source code/i });
		expect(link).toHaveAttribute("href", "https://github.com/x/y");
		expect(link).toHaveAttribute("rel", expect.stringContaining("noopener"));
	});

	it("has the source link in the compact footer when configured", async () => {
		vi.stubEnv("SOURCE_CODE_URL", "https://github.com/x/y");
		usePathname.mockReturnValue("/admin");
		render(await SiteFooter());
		expect(screen.getByRole("link", { name: /source code/i })).toBeInTheDocument();
	});

	it("never links Design system, and shows no real email address", async () => {
		render(await SiteFooter());
		expect(screen.queryByRole("link", { name: /design system/i })).not.toBeInTheDocument();
		for (const link of screen.getAllByRole("link")) {
			const href = link.getAttribute("href") ?? "";
			if (href.startsWith("mailto:")) expect(href).toMatch(/\.example$/);
		}
	});

	it("shows an owner My account and an admin Studio admin in the Account column", async () => {
		getSignedInUser.mockResolvedValue({ id: "o", role: "OWNER", demoSessionId: "d" });
		const { unmount } = render(await SiteFooter());
		expect(screen.getByRole("link", { name: "My account" })).toHaveAttribute("href", "/account");
		unmount();
		getSignedInUser.mockResolvedValue({ id: "a", role: "ADMIN", demoSessionId: "d" });
		render(await SiteFooter());
		expect(screen.getByRole("link", { name: "Studio admin" })).toHaveAttribute("href", "/admin");
	});
});
