import { afterEach, describe, expect, it, vi } from "vitest";
import { pageMetadata } from "@/lib/site/metadata";
import { PUBLIC_SITE_URL, siteUrl } from "@/lib/site/site-url";

afterEach(() => vi.unstubAllEnvs());

describe("siteUrl", () => {
	it("falls back to the public hostname when unset, empty or malformed", () => {
		for (const value of [undefined, "", "  ", "not a url"]) {
			vi.stubEnv("NEXT_PUBLIC_SITE_URL", value);
			expect(siteUrl().toString()).toBe(`${PUBLIC_SITE_URL}/`);
		}
		expect(PUBLIC_SITE_URL).toBe("https://nama-stay.kitmakesthings.com");
	});
	it("uses NEXT_PUBLIC_SITE_URL when valid", () => {
		vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://example.com");
		expect(siteUrl().origin).toBe("https://example.com");
	});
});

describe("pageMetadata", () => {
	it("sets a template title, description, canonical path and Open Graph basics", () => {
		const meta = pageMetadata({ title: "FAQ", description: "Desc", path: "/faq" });
		expect(meta.title).toBe("FAQ");
		expect(meta.description).toBe("Desc");
		expect(meta.alternates?.canonical).toBe("/faq");
		expect(meta.openGraph).toMatchObject({
			type: "website",
			siteName: "Nama-Stay",
			url: "/faq",
			title: "FAQ · Nama-Stay",
			description: "Desc",
		});
	});
	it("uses an absolute title on Home", () => {
		const meta = pageMetadata({ title: "Nama-Stay · Sit. Stay. Stretch.", description: "d", path: "/", absoluteTitle: true });
		expect(meta.title).toEqual({ absolute: "Nama-Stay · Sit. Stay. Stretch." });
		expect(meta.openGraph).toMatchObject({ title: "Nama-Stay · Sit. Stay. Stretch." });
	});
	it("adds the home hero as the preview image and a large Twitter card", () => {
		const meta = pageMetadata({ title: "FAQ", description: "Desc", path: "/faq" });
		expect(meta.openGraph).toMatchObject({ images: ["/images/home/hero.webp"] });
		expect(meta.twitter).toMatchObject({ card: "summary_large_image" });
	});
});
