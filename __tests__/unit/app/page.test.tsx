import { render, screen, within } from "@testing-library/react";
import { createElement, type ImgHTMLAttributes } from "react";
import { describe, expect, it, vi } from "vitest";
import { STUDIO_TEMPLATE } from "@/lib/studio/template";

const { listClassTypes } = vi.hoisted(() => ({ listClassTypes: vi.fn() }));
vi.mock("@/lib/dal/studio", () => ({ listClassTypes }));
vi.mock("next/image", () => ({
	default: ({ fill, preload, ...props }: ImgHTMLAttributes<HTMLImageElement> & { fill?: boolean; preload?: boolean }) =>
		createElement("img", { ...props, "data-fill": fill || undefined, "data-preload": preload || undefined }),
}));

const { default: HomePage } = await import("@/app/page");

listClassTypes.mockResolvedValue(STUDIO_TEMPLATE.classTypes);

describe("Home gallery strip", () => {
	it("has a visible Gallery eyebrow and heading", async () => {
		render(await HomePage());
		const section = screen.getByRole("region", { name: "The studio, mostly still" });
		const heading = within(section).getByRole("heading", { level: 2, name: "The studio, mostly still" });
		expect(heading).not.toHaveClass("sr-only");
		expect(within(section).getByText("Gallery")).not.toHaveClass("sr-only");
	});

	it("links to the full gallery", async () => {
		render(await HomePage());
		expect(screen.getByRole("link", { name: "See the full gallery" })).toHaveAttribute("href", "/gallery");
	});

	it("shows the original five photos in their original order, and opens nothing from them", async () => {
		render(await HomePage());
		const strip = screen.getByRole("list", { name: "Studio gallery" });
		expect(
			within(strip)
				.getAllByRole("img")
				.map((img) => img.getAttribute("src")),
		).toEqual([1, 2, 3, 4, 5].map((n) => `/images/home/gallery-${n}.webp`));
		expect(within(strip).queryByRole("button")).not.toBeInTheDocument();
		expect(within(strip).queryByRole("link")).not.toBeInTheDocument();
		expect(document.body.innerHTML).not.toContain("-large");
	});
});
