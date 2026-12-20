import { describe, expect, it } from "vitest";
import { WEEKDAYS, compareSlots, isWeekday, minutesOfDay } from "@/lib/studio/weekdays";

describe("weekdays", () => {
	it("runs Monday first", () => {
		expect(WEEKDAYS[0]).toBe("MONDAY");
		expect(WEEKDAYS[6]).toBe("SUNDAY");
	});
	it("recognises weekdays only", () => {
		expect(isWeekday("FRIDAY")).toBe(true);
		expect(isWeekday("friday")).toBe(false);
		expect(isWeekday(undefined)).toBe(false);
	});
	it("converts HH:MM to minutes", () => {
		expect(minutesOfDay("00:00")).toBe(0);
		expect(minutesOfDay("09:30")).toBe(570);
		expect(minutesOfDay("21:00")).toBe(1260);
	});
	it("orders slots by day then time", () => {
		const slots = [
			{ weekday: "SUNDAY" as const, startTime: "07:00" },
			{ weekday: "MONDAY" as const, startTime: "18:00" },
			{ weekday: "MONDAY" as const, startTime: "09:30" },
		];
		expect([...slots].sort(compareSlots).map((s) => `${s.weekday} ${s.startTime}`)).toEqual([
			"MONDAY 09:30",
			"MONDAY 18:00",
			"SUNDAY 07:00",
		]);
		expect(compareSlots(slots[1], slots[1])).toBe(0);
	});
});
