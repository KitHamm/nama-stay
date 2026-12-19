import { describe, expect, it, vi } from "vitest";

vi.mock("@/components/DemoBanner", () => ({ DemoBanner: () => null }));
vi.mock("@/components/SiteFooter", () => ({ SiteFooter: () => null }));
vi.mock("@/components/SiteHeader", () => ({ SiteHeader: () => null }));
vi.mock("@/app/fonts", () => ({ fontVariables: "" }));
vi.mock("@/app/globals.css", () => ({}));

const { metadata } = await import("@/app/layout");

describe("root layout metadata", () => {
	it("is noindex, nofollow", () => {
		expect(metadata.robots).toEqual({ index: false, follow: false });
	});
});
