import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { getSignedInUser, switchDemoRole, signOutAction } = vi.hoisted(() => ({
	getSignedInUser: vi.fn(),
	switchDemoRole: vi.fn(),
	signOutAction: vi.fn(),
}));
vi.mock("@/lib/dal", () => ({ getSignedInUser }));
vi.mock("@/app/actions/auth", () => ({ switchDemoRole, signOutAction }));
vi.mock("next/image", () => ({
	// eslint-disable-next-line @next/next/no-img-element
	default: ({ alt }: { alt: string }) => <img alt={alt} />,
}));

const { SiteHeader } = await import("@/components/SiteHeader");

describe("SiteHeader", () => {
	beforeEach(() => {
		vi.clearAllMocks();
	});

	it("offers Sign in when signed out", async () => {
		getSignedInUser.mockResolvedValue(null);
		render(await SiteHeader());
		expect(screen.getByRole("link", { name: "Sign in" })).toHaveAttribute("href", "/sign-in");
		expect(screen.queryByRole("button", { name: "Sign out" })).not.toBeInTheDocument();
		expect(screen.queryByRole("button", { name: /Switch to/ })).not.toBeInTheDocument();
	});

	it("offers the switch to studio admin and sign out to an owner", async () => {
		getSignedInUser.mockResolvedValue({ id: "o1", role: "OWNER", demoSessionId: "d1" });
		render(await SiteHeader());
		expect(screen.getByRole("button", { name: "Switch to studio admin" })).toBeInTheDocument();
		expect(screen.getByRole("button", { name: "Sign out" })).toBeInTheDocument();
		expect(screen.queryByRole("link", { name: "Sign in" })).not.toBeInTheDocument();
	});

	it("offers the switch to dog owner to an admin", async () => {
		getSignedInUser.mockResolvedValue({ id: "a1", role: "ADMIN", demoSessionId: "d1" });
		render(await SiteHeader());
		expect(screen.getByRole("button", { name: "Switch to dog owner" })).toBeInTheDocument();
	});
});
