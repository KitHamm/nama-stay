import { describe, expect, it } from "vitest";
import { dogFormSchema, readDogFormData } from "@/lib/dogs/dog-form";

const valid = { name: "Biscuit", breed: "Beagle", ageYears: "6", notes: "", avatar: "0" };

function errorsFor(input: Record<string, unknown>) {
	const result = dogFormSchema.safeParse(input);
	if (result.success) return null;
	const out: Record<string, string[]> = {};
	for (const issue of result.error.issues) (out[String(issue.path[0])] ??= []).push(issue.message);
	return out;
}

describe("dogFormSchema", () => {
	it("parses a valid form, turning age and avatar into numbers and empty notes into null", () => {
		expect(dogFormSchema.parse(valid)).toEqual({ name: "Biscuit", breed: "Beagle", ageYears: 6, notes: null, avatar: 0 });
	});

	it("trims every field", () => {
		const parsed = dogFormSchema.parse({ name: "  Biscuit ", breed: " Beagle  ", ageYears: " 6 ", notes: "  hi  ", avatar: "3" });
		expect(parsed).toEqual({ name: "Biscuit", breed: "Beagle", ageYears: 6, notes: "hi", avatar: 3 });
	});

	it("counts whitespace only as empty", () => {
		expect(errorsFor({ ...valid, name: "   ", breed: "\t", ageYears: "  " })).toEqual({
			name: ["Enter your dog's name."],
			breed: ["Enter a breed. 'Not sure' is fine."],
			ageYears: ["Enter an age. Use 0 for under one year."],
		});
	});

	it("stores whitespace-only notes as null", () => {
		expect(dogFormSchema.parse({ ...valid, notes: "   \n " }).notes).toBeNull();
	});

	describe("name", () => {
		it("accepts 30 characters and refuses 31", () => {
			expect(errorsFor({ ...valid, name: "a".repeat(30) })).toBeNull();
			expect(errorsFor({ ...valid, name: "a".repeat(31) })).toEqual({ name: ["Use 30 characters or fewer."] });
		});
		it("measures the trimmed value", () => {
			expect(errorsFor({ ...valid, name: ` ${"a".repeat(30)} ` })).toBeNull();
		});
		it("shows only the Enter message when empty or missing", () => {
			expect(errorsFor({ ...valid, name: "" })).toEqual({ name: ["Enter your dog's name."] });
			expect(errorsFor({ ...valid, name: null })).toEqual({ name: ["Enter your dog's name."] });
		});
	});

	describe("breed", () => {
		it("accepts 60 characters and refuses 61", () => {
			expect(errorsFor({ ...valid, breed: "a".repeat(60) })).toBeNull();
			expect(errorsFor({ ...valid, breed: "a".repeat(61) })).toEqual({ breed: ["Use 60 characters or fewer."] });
		});
		it("asks for a breed when empty or missing", () => {
			expect(errorsFor({ ...valid, breed: "" })).toEqual({ breed: ["Enter a breed. 'Not sure' is fine."] });
			expect(errorsFor({ ...valid, breed: null })).toEqual({ breed: ["Enter a breed. 'Not sure' is fine."] });
		});
	});

	describe("age", () => {
		it.each(["0", "1", "30", "07"])("accepts %s", (age) => {
			expect(errorsFor({ ...valid, ageYears: age })).toBeNull();
		});
		it("accepts 0 as under one year and 30 as the top", () => {
			expect(dogFormSchema.parse({ ...valid, ageYears: "0" }).ageYears).toBe(0);
			expect(dogFormSchema.parse({ ...valid, ageYears: "30" }).ageYears).toBe(30);
		});
		it.each(["31", "99", "two", "1.5", "-1", "1e1", "+5", "100", "1,5", "0x10"])("refuses %s with the range message", (age) => {
			expect(errorsFor({ ...valid, ageYears: age })).toEqual({ ageYears: ["Enter a whole number from 0 to 30."] });
		});
		it("asks for an age when empty or missing", () => {
			expect(errorsFor({ ...valid, ageYears: "" })).toEqual({ ageYears: ["Enter an age. Use 0 for under one year."] });
			expect(errorsFor({ ...valid, ageYears: null })).toEqual({ ageYears: ["Enter an age. Use 0 for under one year."] });
		});
	});

	describe("notes", () => {
		it("accepts 500 characters and refuses 501", () => {
			expect(errorsFor({ ...valid, notes: "a".repeat(500) })).toBeNull();
			expect(errorsFor({ ...valid, notes: "a".repeat(501) })).toEqual({ notes: ["Use 500 characters or fewer."] });
		});
		it("keeps line breaks inside the notes", () => {
			expect(dogFormSchema.parse({ ...valid, notes: "a\nb" }).notes).toBe("a\nb");
		});
	});

	describe("avatar", () => {
		it.each(["0", "1", "2", "3", "4", "5", "6", "7"])("accepts %s", (avatar) => {
			expect(dogFormSchema.parse({ ...valid, avatar }).avatar).toBe(Number(avatar));
		});
		it.each(["8", "-1", "a", "", "10", "07", " 1", "1.0", null, undefined])("rejects %j", (avatar) => {
			expect(errorsFor({ ...valid, avatar })?.avatar).toBeDefined();
		});
	});

	it("gives one message per field", () => {
		const errors = errorsFor({ name: "", breed: "", ageYears: "", notes: "a".repeat(501), avatar: "9" });
		expect(errors).not.toBeNull();
		for (const messages of Object.values(errors ?? {})) expect(messages).toHaveLength(1);
		expect(Object.keys(errors ?? {}).sort()).toEqual(["ageYears", "avatar", "breed", "name", "notes"]);
	});
});

describe("readDogFormData", () => {
	it("reads the five fields and treats missing notes as empty", () => {
		const formData = new FormData();
		formData.set("name", "Biscuit");
		formData.set("breed", "Beagle");
		formData.set("ageYears", "6");
		formData.set("avatar", "2");
		expect(readDogFormData(formData)).toEqual({ name: "Biscuit", breed: "Beagle", ageYears: "6", notes: "", avatar: "2" });
	});

	it("leaves a missing required field null so the schema rejects it", () => {
		const read = readDogFormData(new FormData());
		expect(read).toMatchObject({ name: null, breed: null, ageYears: null, avatar: null });
		expect(dogFormSchema.safeParse(read).success).toBe(false);
	});
});
