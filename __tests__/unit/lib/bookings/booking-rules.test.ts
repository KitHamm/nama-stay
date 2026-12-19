import { describe, expect, it } from "vitest";
import { bookingStatus, isRecordId, MAX_RECORD_ID_LENGTH, pastStatus } from "@/lib/bookings/booking-rules";

const NOW = new Date("2026-12-19T12:00:00Z");
const later = new Date("2026-12-19T13:00:00Z");

describe("isRecordId", () => {
	it("accepts a cuid, a UUID and the longest allowed id", () => {
		expect(isRecordId("cm1abc2def3ghi4jkl5mno6pq")).toBe(true);
		expect(isRecordId("123e4567-e89b-12d3-a456-426614174000")).toBe(true);
		expect(isRecordId("a".repeat(MAX_RECORD_ID_LENGTH))).toBe(true);
	});

	it.each([
		["empty", ""],
		["too long", "a".repeat(MAX_RECORD_ID_LENGTH + 1)],
		["a number", 5],
		["null", null],
		["undefined", undefined],
	])("rejects %s", (_label, value) => {
		expect(isRecordId(value)).toBe(false);
	});
});

describe("bookingStatus", () => {
	const base = { startsAt: later, spotsLeft: 3, dogCount: 2, now: NOW };

	it("is open with spots, dogs and a future start", () => {
		expect(bookingStatus(base)).toBe("open");
	});

	it("is started at the start instant and after it, before anything else", () => {
		expect(bookingStatus({ ...base, startsAt: NOW })).toBe("started");
		expect(bookingStatus({ ...base, startsAt: new Date(NOW.getTime() - 1), spotsLeft: 0, dogCount: 0 })).toBe("started");
	});

	it("is open one millisecond before the start", () => {
		expect(bookingStatus({ ...base, startsAt: new Date(NOW.getTime() + 1) })).toBe("open");
	});

	it("is no-dogs before full", () => {
		expect(bookingStatus({ ...base, dogCount: 0, spotsLeft: 0 })).toBe("no-dogs");
	});

	it("is full with no spots", () => {
		expect(bookingStatus({ ...base, spotsLeft: 0 })).toBe("full");
	});
});

describe("pastStatus", () => {
	it("is In progress until the end, then Finished", () => {
		expect(pastStatus(later, NOW)).toBe("In progress");
		expect(pastStatus(NOW, NOW)).toBe("Finished");
		expect(pastStatus(new Date(NOW.getTime() - 1), NOW)).toBe("Finished");
	});
});
