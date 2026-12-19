import { describe, expect, it } from "vitest";
import { resolveTemplateSlots, STUDIO_TEMPLATE, type StudioTemplate } from "@/lib/studio/template";

describe("STUDIO_TEMPLATE", () => {
	it("has the design's 4 class types with their durations and capacities", () => {
		const summary = STUDIO_TEMPLATE.classTypes.map((c) => [c.name, c.durationMinutes, c.capacity, c.ownerAttends]);
		expect(summary).toEqual([
			["Puppy Flow", 40, 8, false],
			["Senior Dog Gentle Stretch", 45, 6, false],
			["Anxious Dog Calm Class", 50, 5, false],
			["Doga", 60, 6, true],
		]);
	});

	it("has the two starter dogs, Biscuit then Juniper, as the description defines them", () => {
		expect(STUDIO_TEMPLATE.starterDogs).toEqual([
			{
				name: "Biscuit",
				breed: "Beagle",
				ageYears: 6,
				notes: "Prefers the corner mat. Food-motivated, so keep snacks out of sight.",
				avatar: 0,
			},
			{ name: "Juniper", breed: "Border Collie", ageYears: 1, notes: "Keen. Rolls over early and often.", avatar: 3 },
		]);
	});

	it("has the 4 instructors", () => {
		expect(STUDIO_TEMPLATE.instructors.map((i) => i.name)).toEqual(["Imogen Aldous", "Tomás Varga", "Ines Okafor-Reid", "Ravi Menon"]);
	});

	it("has 15 weekly slots with unique slugs, and unique slugs for class types and instructors", () => {
		expect(STUDIO_TEMPLATE.weeklySlots).toHaveLength(15);
		for (const list of [STUDIO_TEMPLATE.weeklySlots, STUDIO_TEMPLATE.classTypes, STUDIO_TEMPLATE.instructors]) {
			expect(new Set(list.map((x) => x.slug)).size).toBe(list.length);
		}
	});

	it("gives every class type and instructor image text and a stable slug", () => {
		expect(STUDIO_TEMPLATE.classTypes.map((c) => c.slug)).toContain("puppy-flow");
		expect(STUDIO_TEMPLATE.instructors.map((i) => i.slug)).toContain("imogen-aldous");
		for (const x of [...STUDIO_TEMPLATE.classTypes, ...STUDIO_TEMPLATE.instructors]) {
			expect(x.imageAlt.length).toBeGreaterThan(0);
			expect(x.imagePath.length).toBeGreaterThan(0);
		}
	});

	it("names an existing class type and instructor in every slot, with a valid start time", () => {
		const resolved = resolveTemplateSlots();
		expect(resolved).toHaveLength(15);
		for (const slot of resolved) {
			expect(slot.startTime).toMatch(/^([01]\d|2[0-3]):[0-5]\d$/);
			expect(slot.durationMinutes).toBe(slot.classType.durationMinutes);
		}
	});

	it("keeps every fill target between 0 and the class capacity, with the design's full and nearly-full classes", () => {
		const resolved = resolveTemplateSlots();
		for (const slot of resolved) {
			expect(slot.targetSpotsLeft).toBeGreaterThanOrEqual(0);
			expect(slot.targetSpotsLeft).toBeLessThanOrEqual(slot.classType.capacity);
		}
		const spots = (slug: string) => resolved.find((s) => s.slug === slug)?.targetSpotsLeft;
		expect(spots("tue-senior")).toBe(0);
		expect(spots("wed-anxious")).toBe(0);
		expect(spots("thu-puppy")).toBe(1);
		expect(spots("fri-doga")).toBe(2);
	});

	it("has enough regulars to fill the largest booked count", () => {
		const largestBooked = Math.max(...resolveTemplateSlots().map((s) => s.classType.capacity - s.targetSpotsLeft));
		expect(STUDIO_TEMPLATE.regulars.length).toBeGreaterThanOrEqual(largestBooked);
	});
});

describe("resolveTemplateSlots", () => {
	it("throws for a slot naming an unknown class type or instructor", () => {
		const badClass: StudioTemplate = {
			...STUDIO_TEMPLATE,
			weeklySlots: [{ ...STUDIO_TEMPLATE.weeklySlots[0], classTypeSlug: "nope" }],
		};
		const badInstructor: StudioTemplate = {
			...STUDIO_TEMPLATE,
			weeklySlots: [{ ...STUDIO_TEMPLATE.weeklySlots[0], instructorSlug: "nope" }],
		};
		expect(() => resolveTemplateSlots(badClass)).toThrow();
		expect(() => resolveTemplateSlots(badInstructor)).toThrow();
	});
});
