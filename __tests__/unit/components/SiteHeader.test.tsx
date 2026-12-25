import { render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { getSignedInUser, switchDemoRole, signOutAction } = vi.hoisted(() => ({
	getSignedInUser: vi.fn(),
	switchDemoRole: vi.fn(),
	signOutAction: vi.fn(),
}));
vi.mock("@/lib/dal", () => ({ getSignedInUser }));
vi.mock("@/app/actions/auth", () => ({ switchDemoRole, signOutAction }));
vi.mock("next/navigation", () => ({ usePathname: () => "/" }));
vi.mock("next/image", () => ({
	default: ({ alt }: { alt: string }) => <span role="img" aria-label={alt} />,
}));

const { SiteHeader } = await import("@/components/SiteHeader");

const UNBUILT = /schedule|gallery/i;

describe("SiteHeader", () => {
	beforeEach(() => {
		vi.clearAllMocks();
	});

	it("offers Sign in and the guest links when signed out", async () => {
		getSignedInUser.mockResolvedValue(null);
		const { container } = render(await SiteHeader());
		expect(screen.getAllByRole("link", { name: "Sign in" })[0]).toHaveAttribute("href", "/sign-in");
		const nav = screen.getByRole("navigation", { name: "Main" });
		expect(
			within(nav)
				.getAllByRole("link")
				.map((l) => l.textContent),
		).toEqual(["Classes", "Timetable", "Instructors", "Gallery", "FAQ", "Contact"]);
		expect(within(nav).getByRole("link", { name: "Gallery" })).toHaveAttribute("href", "/gallery");
		const drawer = container.querySelector("dialog") as HTMLElement;
		const inDrawer = within(drawer)
			.getAllByRole("link", { hidden: true })
			.map((l) => l.textContent);
		expect(inDrawer.indexOf("Gallery")).toBe(inDrawer.indexOf("Instructors") + 1);
		expect(screen.queryByRole("button", { name: "Sign out" })).not.toBeInTheDocument();
		expect(screen.queryByRole("button", { name: /Switch to/ })).not.toBeInTheDocument();
		expect(container.querySelector("header")).toHaveClass("bg-surface");
	});

	it("shows an owner their links, name, role switch and Sign out", async () => {
		getSignedInUser.mockResolvedValue({ id: "o1", role: "OWNER", name: "Olive Owner", demoSessionId: "d1" });
		render(await SiteHeader());
		const nav = screen.getByRole("navigation", { name: "Main" });
		expect(
			within(nav)
				.getAllByRole("link")
				.map((l) => l.textContent),
		).toEqual(["Classes", "Timetable", "My dogs", "Instructors", "FAQ", "Contact", "Inbox", "My account"]);
		expect(screen.getByText("Signed in as Olive Owner")).toBeInTheDocument();
		expect(screen.getAllByRole("button", { name: "Switch to studio admin", hidden: true }).length).toBeGreaterThan(0);
		expect(screen.getAllByRole("button", { name: "Sign out", hidden: true }).length).toBeGreaterThan(0);
		expect(screen.queryByRole("link", { name: "Sign in" })).not.toBeInTheDocument();
	});

	it("shows an admin Timetable, Classes and schedule, Public site, the raised style, role switch and Sign out", async () => {
		getSignedInUser.mockResolvedValue({ id: "a1", role: "ADMIN", name: "Ada Admin", demoSessionId: "d1" });
		const { container } = render(await SiteHeader());
		const nav = screen.getByRole("navigation", { name: "Main" });
		expect(within(nav).getByRole("link", { name: "Timetable" })).toHaveAttribute("href", "/admin");
		expect(within(nav).getByRole("link", { name: "Classes and schedule" })).toHaveAttribute("href", "/admin/classes");
		expect(within(nav).getByRole("link", { name: "Public site" })).toHaveAttribute("href", "/");
		expect(within(nav).getByRole("link", { name: "Inbox" })).toHaveAttribute("href", "/inbox");
		expect(within(nav).queryByRole("link", { name: "Classes" })).not.toBeInTheDocument();
		expect(within(nav).queryByRole("link", { name: "Contact" })).not.toBeInTheDocument();
		expect(screen.getByText("Signed in as Ada Admin")).toBeInTheDocument();
		expect(screen.getAllByRole("button", { name: "Switch to dog owner", hidden: true }).length).toBeGreaterThan(0);
		expect(screen.getAllByRole("button", { name: "Sign out", hidden: true }).length).toBeGreaterThan(0);
		expect(container.querySelector("header")).toHaveClass("bg-surface-raised");
	});

	it.each([
		["OWNER", "Olive Owner"],
		["ADMIN", "Ada Admin"],
	] as const)(
		"keeps the %s name, role switch and Sign out out of the bar and in the drawer, with the menu button always shown",
		async (role, name) => {
			getSignedInUser.mockResolvedValue({ id: "u", role, name, demoSessionId: "d" });
			const { container } = render(await SiteHeader());
			const header = container.querySelector("header") as HTMLElement;
			const dialog = header.querySelector("dialog") as HTMLElement;
			const menuButton = screen.getByRole("button", { name: "Open menu" });
			expect(menuButton.className).not.toContain("lg:hidden");
			expect(dialog).toHaveTextContent(`Signed in as ${name}`);
			const outside = (el: Element) => !dialog.contains(el);
			expect(screen.getAllByRole("button", { name: /^Switch to/, hidden: true }).filter(outside)).toHaveLength(0);
			expect(screen.getAllByRole("button", { name: "Sign out", hidden: true }).filter(outside)).toHaveLength(0);
			expect(screen.getAllByRole("button", { name: /^Switch to/, hidden: true }).length).toBeGreaterThan(0);
			expect(screen.getAllByRole("button", { name: "Sign out", hidden: true }).length).toBeGreaterThan(0);
		},
	);

	it("keeps Sign in in the bar and the menu button lg:hidden when signed out", async () => {
		getSignedInUser.mockResolvedValue(null);
		const { container } = render(await SiteHeader());
		const dialog = container.querySelector("dialog") as HTMLElement;
		const barSignIn = screen.getAllByRole("link", { name: "Sign in", hidden: true }).filter((el) => !dialog.contains(el));
		expect(barSignIn).toHaveLength(1);
		expect(screen.getByRole("button", { name: "Open menu" }).className).toContain("lg:hidden");
	});

	it.each([null, "OWNER", "ADMIN"] as const)("never links to an unbuilt page for %s", async (role) => {
		getSignedInUser.mockResolvedValue(role ? { id: "u", role, name: "N", demoSessionId: "d" } : null);
		render(await SiteHeader());
		// The admin's Classes and schedule page exists now; nobody else has a schedule link. Only signed-out visitors have a
		// Gallery link in the header.
		const unbuilt = role === "ADMIN" ? /gallery/i : role === "OWNER" ? UNBUILT : /schedule/i;
		for (const link of screen.getAllByRole("link")) expect(link.textContent ?? "").not.toMatch(unbuilt);
	});
});
