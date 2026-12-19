import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { usePathname } = vi.hoisted(() => ({ usePathname: vi.fn() }));
vi.mock("next/navigation", () => ({ usePathname }));

const { NavLinks } = await import("@/components/NavLinks");

const LINKS = [
	{ label: "Classes", href: "/classes" },
	{ label: "FAQ", href: "/faq" },
];

describe("NavLinks", () => {
	beforeEach(() => vi.clearAllMocks());

	it("marks only the current link", () => {
		usePathname.mockReturnValue("/faq");
		render(<NavLinks links={LINKS} label="Main" variant="bar" />);
		expect(screen.getByRole("link", { name: "FAQ" })).toHaveAttribute("aria-current", "page");
		expect(screen.getByRole("link", { name: "Classes" })).not.toHaveAttribute("aria-current");
	});

	it("marks the parent link on a child path", () => {
		usePathname.mockReturnValue("/classes/puppy-flow");
		render(<NavLinks links={LINKS} label="Menu" variant="drawer" />);
		expect(screen.getByRole("link", { name: "Classes" })).toHaveAttribute("aria-current", "page");
		expect(screen.getByRole("link", { name: "FAQ" })).not.toHaveAttribute("aria-current");
	});

	it("marks nothing for a null pathname", () => {
		usePathname.mockReturnValue(null);
		render(<NavLinks links={LINKS} label="Main" variant="bar" />);
		expect(document.querySelectorAll("[aria-current]")).toHaveLength(0);
	});

	it("labels the navigation", () => {
		usePathname.mockReturnValue("/");
		render(<NavLinks links={LINKS} label="Menu" variant="drawer" />);
		expect(screen.getByRole("navigation", { name: "Menu" })).toBeInTheDocument();
	});

	it("gives current and other bar links the same rounding", () => {
		usePathname.mockReturnValue("/faq");
		render(<NavLinks links={LINKS} label="Main" variant="bar" />);
		expect(screen.getByRole("link", { name: "FAQ" })).toHaveClass("rounded-full");
		expect(screen.getByRole("link", { name: "Classes" })).toHaveClass("rounded-full");
	});

	it("keeps the pill on the current bar link and draws its underline inside it, not as a border colour", () => {
		usePathname.mockReturnValue("/faq");
		render(<NavLinks links={LINKS} label="Main" variant="bar" />);
		const current = screen.getByRole("link", { name: "FAQ" });
		expect(current).toHaveClass("rounded-full", "border-transparent", "after:bg-accent");
		expect(current).not.toHaveClass("border-accent");
		expect(screen.getByRole("link", { name: "Classes" })).not.toHaveClass("after:bg-accent");
	});
});
