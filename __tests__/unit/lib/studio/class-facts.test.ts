import { describe, expect, it } from "vitest";
import { capacityLabel, firstSentence, ownerLabel } from "@/lib/studio/class-facts";

describe("firstSentence", () => {
	it("cuts after the first full stop and space, keeping the full stop", () => {
		expect(firstSentence("One sentence. Two sentence. Three.")).toBe("One sentence.");
	});
	it("returns the whole text without a '. '", () => {
		expect(firstSentence("Only one sentence.")).toBe("Only one sentence.");
		expect(firstSentence("")).toBe("");
	});
});

describe("capacityLabel", () => {
	it("counts dogs", () => expect(capacityLabel({ capacity: 8, ownerAttends: false })).toBe("8 dogs"));
	it("counts dog and owner pairs when the owner attends", () =>
		expect(capacityLabel({ capacity: 6, ownerAttends: true })).toBe("6 dog and owner pairs"));
	it("is singular for 1", () => {
		expect(capacityLabel({ capacity: 1, ownerAttends: false })).toBe("1 dog");
		expect(capacityLabel({ capacity: 1, ownerAttends: true })).toBe("1 dog and owner pair");
	});
});

describe("ownerLabel", () => {
	it("says the owner joins in", () => expect(ownerLabel({ ownerAttends: true, ownerNote: "ignored" })).toBe("Joins in on the mat"));
	it("says the owner does not take part, with the note", () =>
		expect(ownerLabel({ ownerAttends: false, ownerNote: "Watch from the bench." })).toBe("Does not take part. Watch from the bench."));
	it("trims when the note is empty", () => expect(ownerLabel({ ownerAttends: false, ownerNote: "" })).toBe("Does not take part."));
});
