import { describe, expect, it } from "vitest";
import { fillCount, regularsForSlot } from "@/lib/studio/fill-plan";
import { STUDIO_TEMPLATE } from "@/lib/studio/template";

describe("fillCount", () => {
	it("is capacity minus the target spots left", () => {
		expect(fillCount(8, 1)).toBe(7);
		expect(fillCount(6, 0)).toBe(6);
		expect(fillCount(8, 8)).toBe(0);
	});

	it("never goes below 0", () => {
		expect(fillCount(4, 6)).toBe(0);
	});
});

describe("regularsForSlot", () => {
	it("starts at the slot's own index", () => {
		expect(regularsForSlot(2, 3, 12)).toEqual([2, 3, 4]);
	});

	it("wraps past the last regular", () => {
		expect(regularsForSlot(10, 4, 12)).toEqual([10, 11, 0, 1]);
	});

	it("returns nothing for a count of 0", () => {
		expect(regularsForSlot(5, 0, 12)).toEqual([]);
	});

	it("allows exactly as many as there are regulars, each once", () => {
		const picked = regularsForSlot(7, 12, 12);
		expect(new Set(picked).size).toBe(12);
	});

	it("throws when a slot needs more regulars than exist", () => {
		expect(() => regularsForSlot(0, 13, 12)).toThrow();
	});
});

describe("the template's fill plan", () => {
	it("never needs more regulars than the template has", () => {
		const classCapacity = new Map(STUDIO_TEMPLATE.classTypes.map((c) => [c.slug, c.capacity]));
		for (const [index, slot] of STUDIO_TEMPLATE.weeklySlots.entries()) {
			const count = fillCount(classCapacity.get(slot.classTypeSlug)!, slot.targetSpotsLeft);
			expect(() => regularsForSlot(index, count, STUDIO_TEMPLATE.regulars.length)).not.toThrow();
		}
	});

	it("has the description's headline slots: Tue Senior and Wed Calm full, Thu Puppy 1 left, Fri Doga 2 left", () => {
		const target = (slug: string) => STUDIO_TEMPLATE.weeklySlots.find((s) => s.slug === slug)?.targetSpotsLeft;
		expect(target("tue-senior")).toBe(0);
		expect(target("wed-anxious")).toBe(0);
		expect(target("thu-puppy")).toBe(1);
		expect(target("fri-doga")).toBe(2);
	});
});
