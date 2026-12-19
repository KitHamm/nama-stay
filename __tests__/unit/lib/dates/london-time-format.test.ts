import { describe, expect, it } from "vitest";
import { calendarDateKey, formatLondonTime } from "@/lib/dates/london-time";

describe("formatLondonTime", () => {
	it("shows GMT times as they are in UTC", () => {
		expect(formatLondonTime(new Date("2026-01-15T09:30:00Z"))).toBe("09:30");
	});
	it("shows BST times an hour ahead of UTC", () => {
		expect(formatLondonTime(new Date("2026-07-15T08:30:00Z"))).toBe("09:30");
	});
	it("shows midnight as 00:00 on the 24-hour clock", () => {
		expect(formatLondonTime(new Date("2026-07-14T23:00:00Z"))).toBe("00:00");
	});
	it("shows the evening on the 24-hour clock", () => {
		expect(formatLondonTime(new Date("2026-01-15T18:05:00Z"))).toBe("18:05");
	});
	it("follows the spring clock change", () => {
		expect(formatLondonTime(new Date("2026-03-29T00:30:00Z"))).toBe("00:30");
		expect(formatLondonTime(new Date("2026-03-29T01:30:00Z"))).toBe("02:30");
	});
});

describe("calendarDateKey", () => {
	it("zero-pads month and day", () => expect(calendarDateKey({ year: 2026, month: 3, day: 4 })).toBe("2026-03-04"));
	it("leaves two-digit parts alone", () => expect(calendarDateKey({ year: 2026, month: 12, day: 19 })).toBe("2026-12-19"));
});
