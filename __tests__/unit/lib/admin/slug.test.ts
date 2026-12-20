import { describe, expect, it } from "vitest";
import { slugify, uniqueSlug } from "@/lib/admin/slug";

describe("slugify", () => {
	it("lower-cases and joins words with hyphens", () => {
		expect(slugify("Puppy Flow", "class")).toBe("puppy-flow");
	});
	it("drops accents and collapses punctuation runs", () => {
		expect(slugify("  Café -- Crème!!  ", "class")).toBe("cafe-creme");
	});
	it("uses the fallback when nothing usable is left", () => {
		expect(slugify("!!! ???", "class")).toBe("class");
		expect(slugify("🐕🐕", "class")).toBe("class");
		expect(slugify("", "class")).toBe("class");
	});
	it("keeps at most 50 characters and never ends in a hyphen", () => {
		const slug = slugify(`${"a".repeat(49)} bbbbbb`, "class");
		expect(slug.length).toBeLessThanOrEqual(50);
		expect(slug.endsWith("-")).toBe(false);
		expect(slug).toBe("a".repeat(49));
	});
});

describe("uniqueSlug", () => {
	it("returns the base when free", () => {
		expect(uniqueSlug("doga", new Set(["other"]))).toBe("doga");
	});
	it("suffixes from -2 until free", () => {
		expect(uniqueSlug("doga", new Set(["doga"]))).toBe("doga-2");
		expect(uniqueSlug("doga", new Set(["doga", "doga-2", "doga-3"]))).toBe("doga-4");
	});
});
