import { describe, expect, it } from "vitest";
import { addCalendarDays, dayOfWeek, londonDateOf, londonWallClockToUtc, parseWallClockTime } from "@/lib/dates/london-time";

describe("londonWallClockToUtc", () => {
	it("gives 10:00 UTC for 10:00 in winter and 09:00 UTC in summer", () => {
		expect(londonWallClockToUtc({ year: 2026, month: 1, day: 15 }, "10:00").toISOString()).toBe("2026-01-15T10:00:00.000Z");
		expect(londonWallClockToUtc({ year: 2026, month: 7, day: 15 }, "10:00").toISOString()).toBe("2026-07-15T09:00:00.000Z");
	});

	it("is right the days around the spring clock change (29 March 2026)", () => {
		const at = (day: number) => londonWallClockToUtc({ year: 2026, month: 3, day }, "10:00").toISOString();
		expect(at(27)).toBe("2026-03-27T10:00:00.000Z");
		expect(at(28)).toBe("2026-03-28T10:00:00.000Z");
		expect(at(29)).toBe("2026-03-29T09:00:00.000Z");
		expect(at(30)).toBe("2026-03-30T09:00:00.000Z");
	});

	it("is right the days around the autumn clock change (25 October 2026)", () => {
		const at = (day: number) => londonWallClockToUtc({ year: 2026, month: 10, day }, "10:00").toISOString();
		expect(at(23)).toBe("2026-10-23T09:00:00.000Z");
		expect(at(24)).toBe("2026-10-24T09:00:00.000Z");
		expect(at(25)).toBe("2026-10-25T10:00:00.000Z");
		expect(at(26)).toBe("2026-10-26T10:00:00.000Z");
	});

	it("handles early and late times on a clock-change day", () => {
		expect(londonWallClockToUtc({ year: 2026, month: 3, day: 29 }, "00:30").toISOString()).toBe("2026-03-29T00:30:00.000Z");
		expect(londonWallClockToUtc({ year: 2026, month: 3, day: 29 }, "23:30").toISOString()).toBe("2026-03-29T22:30:00.000Z");
		expect(londonWallClockToUtc({ year: 2026, month: 10, day: 25 }, "23:30").toISOString()).toBe("2026-10-25T23:30:00.000Z");
	});
});

describe("londonDateOf", () => {
	it("uses the London date, not UTC's", () => {
		expect(londonDateOf(new Date("2026-07-15T23:30:00Z"))).toEqual({ year: 2026, month: 7, day: 16 });
		expect(londonDateOf(new Date("2026-01-15T23:30:00Z"))).toEqual({ year: 2026, month: 1, day: 15 });
	});
});

describe("calendar helpers", () => {
	it("adds days across month and year ends", () => {
		expect(addCalendarDays({ year: 2026, month: 12, day: 30 }, 3)).toEqual({ year: 2027, month: 1, day: 2 });
		expect(addCalendarDays({ year: 2026, month: 3, day: 1 }, -1)).toEqual({ year: 2026, month: 2, day: 28 });
	});

	it("gives the day of the week with Sunday as 0", () => {
		expect(dayOfWeek({ year: 2026, month: 12, day: 19 })).toBe(6);
		expect(dayOfWeek({ year: 2026, month: 12, day: 20 })).toBe(0);
	});
});

describe("parseWallClockTime", () => {
	it("reads valid times", () => {
		expect(parseWallClockTime("09:30")).toEqual({ hour: 9, minute: 30 });
		expect(parseWallClockTime("00:00")).toEqual({ hour: 0, minute: 0 });
		expect(parseWallClockTime("23:59")).toEqual({ hour: 23, minute: 59 });
	});

	it.each(["9:30", "24:00", "", "10:60", "10:5", "1000", "10:00:00", "ab:cd"])("rejects %j", (time) => {
		expect(() => parseWallClockTime(time)).toThrow();
	});
});
