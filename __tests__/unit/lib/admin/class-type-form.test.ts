import { describe, expect, it } from "vitest";
import { classTypeFormSchema, readClassTypeFormData } from "@/lib/admin/class-type-form";

const valid = {
	name: "Sunrise Stretch",
	blurb: "A calm start.",
	whoFor: "",
	ownerNote: "",
	durationMinutes: "45",
	capacity: "8",
	ownerAttends: false,
};

function errorsFor(over: Record<string, unknown>) {
	const result = classTypeFormSchema.safeParse({ ...valid, ...over });
	if (result.success) return null;
	const out: Record<string, string[]> = {};
	for (const issue of result.error.issues) (out[String(issue.path[0])] ??= []).push(issue.message);
	return out;
}

describe("classTypeFormSchema", () => {
	it("accepts valid input and turns the numbers into numbers", () => {
		const result = classTypeFormSchema.safeParse(valid);
		expect(result.success).toBe(true);
		expect(result.data).toMatchObject({ name: "Sunrise Stretch", durationMinutes: 45, capacity: 8, whoFor: "", ownerNote: "" });
	});

	describe("name", () => {
		it("is required", () => {
			expect(errorsFor({ name: "" })?.name).toEqual(["Enter a name."]);
			expect(errorsFor({ name: "   " })?.name).toEqual(["Enter a name."]);
			expect(errorsFor({ name: null })?.name).toEqual(["Enter a name."]);
		});
		it("allows 60 characters and refuses 61", () => {
			expect(errorsFor({ name: "a".repeat(60) })).toBeNull();
			expect(errorsFor({ name: "a".repeat(61) })?.name).toEqual(["Use 60 characters or fewer."]);
		});
		it("trims", () => {
			expect(classTypeFormSchema.parse({ ...valid, name: "  Doga  " }).name).toBe("Doga");
		});
		it("refuses control characters, including line breaks", () => {
			expect(errorsFor({ name: "Do\nga" })?.name).toHaveLength(1);
			expect(errorsFor({ name: "Do\u0000ga" })?.name).toHaveLength(1);
			expect(errorsFor({ name: "Do\tga" })?.name).toHaveLength(1);
		});
	});

	describe("description, who-for and owner note", () => {
		it("requires a description", () => {
			expect(errorsFor({ blurb: "" })?.blurb).toEqual(["Enter a description."]);
			expect(errorsFor({ blurb: "  \n " })?.blurb).toEqual(["Enter a description."]);
		});
		it("allows 600 characters and refuses 601, for all three", () => {
			for (const field of ["blurb", "whoFor", "ownerNote"]) {
				expect(errorsFor({ [field]: "a".repeat(600) })).toBeNull();
				expect(errorsFor({ [field]: "a".repeat(601) })?.[field]).toEqual(["Use 600 characters or fewer."]);
			}
		});
		it("counts a browser's \\r\\n as one character", () => {
			expect(errorsFor({ blurb: `${"a".repeat(299)}\r\n${"b".repeat(300)}` })).toBeNull();
		});
		it("lets who-for and owner note be empty", () => {
			expect(errorsFor({ whoFor: "", ownerNote: "" })).toBeNull();
		});
		it("allows line breaks but refuses other control characters", () => {
			expect(errorsFor({ blurb: "line one\nline two" })).toBeNull();
			expect(errorsFor({ blurb: "bad\u0007bell" })?.blurb).toEqual(["Remove hidden characters from this text."]);
			expect(errorsFor({ whoFor: "bad\u0000" })?.whoFor).toEqual(["Remove hidden characters from this text."]);
			expect(errorsFor({ ownerNote: "tab\there" })?.ownerNote).toEqual(["Remove hidden characters from this text."]);
		});
	});

	describe("duration", () => {
		const message = "Enter minutes from 10 to 180, in steps of 5.";
		it.each(["10", "45", "180"])("accepts %s", (value) => {
			expect(errorsFor({ durationMinutes: value })).toBeNull();
		});
		it.each(["", "  ", "abc", "9", "5", "181", "200", "47", "1.5", "-10", "1e2", "0045x"])("refuses %j", (value) => {
			const messages = errorsFor({ durationMinutes: value })?.durationMinutes ?? [];
			expect(messages.length).toBeGreaterThan(0);
			expect(new Set(messages)).toEqual(new Set([message]));
		});
		it("refuses a missing value", () => {
			expect(errorsFor({ durationMinutes: null })?.durationMinutes).toEqual([message]);
		});
	});

	describe("capacity", () => {
		const message = "Enter a capacity from 1 to 30.";
		it.each(["1", "30", "12"])("accepts %s", (value) => {
			expect(errorsFor({ capacity: value })).toBeNull();
		});
		it.each(["", "0", "31", "-1", "2.5", "abc", "1e1"])("refuses %j", (value) => {
			expect(errorsFor({ capacity: value })?.capacity).toEqual([message]);
		});
	});
});

describe("readClassTypeFormData", () => {
	it("reads the fields, with the optional texts empty when missing and the checkbox on only for 'on'", () => {
		const data = new FormData();
		data.set("name", "Doga");
		data.set("blurb", "b");
		data.set("durationMinutes", "30");
		data.set("capacity", "5");
		expect(readClassTypeFormData(data)).toEqual({
			name: "Doga",
			blurb: "b",
			whoFor: "",
			ownerNote: "",
			durationMinutes: "30",
			capacity: "5",
			ownerAttends: false,
		});
		data.set("ownerAttends", "on");
		expect(readClassTypeFormData(data).ownerAttends).toBe(true);
		data.set("ownerAttends", "true");
		expect(readClassTypeFormData(data).ownerAttends).toBe(false);
	});
});
