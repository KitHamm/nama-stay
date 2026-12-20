import { describe, expect, it } from "vitest";
import { slotFormSchema } from "@/lib/admin/slot-form";

const valid = {
	weekday: "MONDAY",
	startTime: "09:30",
	classTypeId: "clx0000000000000000000001",
	instructorId: "clx0000000000000000000002",
};

function errorsFor(over: Record<string, unknown>) {
	const result = slotFormSchema.safeParse({ ...valid, ...over });
	if (result.success) return null;
	const out: Record<string, string[]> = {};
	for (const issue of result.error.issues) (out[String(issue.path[0])] ??= []).push(issue.message);
	return out;
}

describe("slotFormSchema", () => {
	it("accepts valid input", () => {
		expect(slotFormSchema.safeParse(valid).success).toBe(true);
	});
	it.each(["MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY", "SUNDAY"])("accepts %s", (weekday) => {
		expect(errorsFor({ weekday })).toBeNull();
	});
	it.each(["", "monday", "FUNDAY", null])("refuses the day %j", (weekday) => {
		expect(errorsFor({ weekday })?.weekday).toEqual(["Pick a day."]);
	});
	it.each(["06:00", "21:00", "09:05", "12:00"])("accepts the start time %s", (startTime) => {
		expect(errorsFor({ startTime })).toBeNull();
	});
	it.each(["05:59", "21:01", "00:00", "23:59", "9:30", "09:60", "24:00", "ab:cd", "", "0930", "09:30:00", null])(
		"refuses the start time %j",
		(startTime) => {
			expect(errorsFor({ startTime })?.startTime).toEqual(["Enter a start time between 06:00 and 21:00."]);
		},
	);
	it.each(["", "   ", "x".repeat(65), null])("refuses a class that is %j", (classTypeId) => {
		expect(errorsFor({ classTypeId })?.classTypeId).toEqual(["Pick a class."]);
	});
	it.each(["", "   ", "x".repeat(65), null])("refuses an instructor that is %j", (instructorId) => {
		expect(errorsFor({ instructorId })?.instructorId).toEqual(["Pick an instructor."]);
	});
});
