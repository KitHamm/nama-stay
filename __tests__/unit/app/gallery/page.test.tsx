import { render, screen, within } from "@testing-library/react";
import { createElement, type ImgHTMLAttributes } from "react";
import { describe, expect, it, vi } from "vitest";
import { GALLERY_PHOTOS } from "@/lib/content/gallery";

vi.mock("next/image", () => ({
	default: ({ fill, ...props }: ImgHTMLAttributes<HTMLImageElement> & { fill?: boolean }) =>
		createElement("img", { ...props, "data-fill": fill || undefined }),
}));

const { default: GalleryPage, metadata } = await import("@/app/gallery/page");

describe("Gallery page", () => {
	it("has the page head's eyebrow, one h1 and lead", () => {
		render(<GalleryPage />);
		expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
		expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("The studio, mostly still");
		expect(screen.getByText("Gallery")).toBeInTheDocument();
		expect(screen.getByText("Photographs from ordinary classes. Nobody was asked to pose. Several did.")).toBeInTheDocument();
	});

	it("shows twelve buttons in page order, each named with what it opens by its photo's alt text", () => {
		render(<GalleryPage />);
		const buttons = within(screen.getByRole("list")).getAllByRole("button");
		expect(buttons).toHaveLength(12);
		buttons.forEach((button, i) => {
			const { alt, src } = GALLERY_PHOTOS[i];
			// jsdom drops the space after the colon that a browser keeps; the browser spec checks the exact name.
			expect(button).toHaveAccessibleName(expect.stringMatching(/^View larger:/));
			expect(button.textContent).toBe("View larger: ");
			expect(within(button).getByRole("img", { name: alt })).toBeInTheDocument();
			expect(button).toHaveAttribute("type", "button");
			expect(button.querySelector("img")).toHaveAttribute("src", src);
		});
	});

	it("shows no caption and loads no large file with the page", () => {
		const { container } = render(<GalleryPage />);
		for (const { caption } of GALLERY_PHOTOS) expect(container).not.toHaveTextContent(caption);
		expect(container.innerHTML).not.toContain("-large");
	});

	it("starts with the lightbox closed", () => {
		render(<GalleryPage />);
		expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
	});

	it("has its own title, description, canonical address and Open Graph basics", () => {
		expect(metadata.title).toBe("Gallery");
		expect(metadata.description).toEqual(expect.stringContaining("Photographs"));
		expect(metadata.alternates?.canonical).toBe("/gallery");
		expect(metadata.openGraph).toMatchObject({
			type: "website",
			url: "/gallery",
			title: "Gallery · Nama-Stay",
			description: metadata.description,
		});
	});

	it("does not override the site-wide noindex", () => {
		expect(metadata.robots).toBeUndefined();
	});
});
