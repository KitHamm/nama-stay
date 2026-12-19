import { describe, expect, it } from "vitest";
import { dogFlashMessage, encodeDogFlash } from "@/lib/dogs/flash";

describe("dogFlashMessage", () => {
	it.each(["added", "updated", "removed"] as const)("builds the %s message from what the actions encode", (kind) => {
		expect(dogFlashMessage(encodeDogFlash(kind, "Biscuit"))).toBe(`Biscuit has been ${kind}.`);
	});

	it("accepts a 30-character name and refuses 31", () => {
		expect(dogFlashMessage(encodeDogFlash("added", "a".repeat(30)))).toBe(`${"a".repeat(30)} has been added.`);
		expect(dogFlashMessage(encodeDogFlash("added", "a".repeat(31)))).toBeNull();
	});

	it("keeps names with quotes and angle brackets as plain text", () => {
		expect(dogFlashMessage(encodeDogFlash("added", `<b>"Rex"</b>`))).toBe(`<b>"Rex"</b> has been added.`);
	});

	it.each([
		["undefined", undefined],
		["empty", ""],
		["not JSON", "{oops"],
		["a string", JSON.stringify("added")],
		["null", "null"],
		["an array", "[]"],
		["no name", JSON.stringify({ kind: "added" })],
		["no kind", JSON.stringify({ name: "Biscuit" })],
		["an unknown kind", JSON.stringify({ kind: "deleted", name: "Biscuit" })],
		["an empty name", JSON.stringify({ kind: "added", name: "" })],
		["a numeric name", JSON.stringify({ kind: "added", name: 5 })],
	])("returns null for %s", (_label, value) => {
		expect(dogFlashMessage(value)).toBeNull();
	});
});
