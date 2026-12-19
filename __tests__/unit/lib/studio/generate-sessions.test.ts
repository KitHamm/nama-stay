import { describe, expect, it } from "vitest";
import { londonDateOf, londonWallClockToUtc } from "@/lib/dates/london-time";
import { generateOccurrences, SESSION_HORIZON_DAYS, type SlotForGeneration } from "@/lib/studio/generate-sessions";
import { resolveTemplateSlots } from "@/lib/studio/template";

const DAY = 24 * 60 * 60 * 1000;
const slots = resolveTemplateSlots();

describe("generateOccurrences with the template", () => {
	it("gives exactly 60 occurrences, 4 per slot, whatever weekday now is", () => {
		// 14 consecutive days cover every weekday twice, at a time that is neither early nor late.
		for (let i = 0; i < 14; i++) {
			const now = new Date(Date.UTC(2026, 5, 1 + i, 12, 0));
			const result = generateOccurrences(slots, now);
			expect(result).toHaveLength(60);
			for (const slot of slots) expect(result.filter((o) => o.slot.slug === slot.slug)).toHaveLength(4);
		}
	});

	it("gives 60 across the spring and autumn clock changes", () => {
		for (const start of ["2026-03-10T12:00:00Z", "2026-03-25T08:00:00Z", "2026-10-05T12:00:00Z", "2026-10-20T20:00:00Z"]) {
			expect(generateOccurrences(slots, new Date(start))).toHaveLength(60);
		}
	});

	it("keeps each slot's London wall-clock start on its own date across a clock change", () => {
		const now = new Date("2026-03-20T12:00:00Z");
		const result = generateOccurrences(slots, now);
		const utcHours = new Set<number>();
		for (const o of result) {
			const date = londonDateOf(o.startsAt);
			expect(o.startsAt.getTime()).toBe(londonWallClockToUtc(date, o.slot.startTime).getTime());
			if (o.slot.slug === "mon-puppy") utcHours.add(o.startsAt.getUTCHours());
		}
		// Monday 09:30 is 09:30 UTC before 29 March and 08:30 UTC after it.
		expect([...utcHours].sort((a, b) => a - b)).toEqual([8, 9]);
	});

	it("sets endsAt to startsAt plus the duration and returns results in start order", () => {
		const result = generateOccurrences(slots, new Date("2026-06-03T12:00:00Z"));
		for (const o of result) expect(o.endsAt.getTime() - o.startsAt.getTime()).toBe(o.slot.durationMinutes * 60_000);
		for (let i = 1; i < result.length; i++)
			expect(result[i].startsAt.getTime()).toBeGreaterThanOrEqual(result[i - 1].startsAt.getTime());
	});

	it("generates nothing at or before now", () => {
		const now = new Date("2026-06-03T12:00:00Z");
		for (const o of generateOccurrences(slots, now)) expect(o.startsAt.getTime()).toBeGreaterThan(now.getTime());
	});

	it("uses London's date near midnight (late evening UTC in summer is already tomorrow)", () => {
		// 23:30 UTC on Sat 13 June is 00:30 on Sun 14 June in London. Sunday's 10:00 slot is later today.
		const now = new Date("2026-06-13T23:30:00Z");
		const result = generateOccurrences(slots, now);
		expect(result[0].slot.slug).toBe("sun-doga");
		expect(result[0].startsAt.toISOString()).toBe("2026-06-14T09:00:00.000Z");
		expect(result).toHaveLength(60);
	});
});

describe("generateOccurrences boundaries", () => {
	const monday: SlotForGeneration = { weekday: "MONDAY", startTime: "10:00", durationMinutes: 60 };
	// Monday 1 June 2026 (BST): 10:00 London is 09:00 UTC.

	it("skips a slot that already started today and generates its day-28 occurrence instead", () => {
		const now = new Date("2026-06-01T09:30:00Z");
		const result = generateOccurrences([monday], now);
		expect(result).toHaveLength(4);
		expect(result[0].startsAt.toISOString()).toBe("2026-06-08T09:00:00.000Z");
		expect(result[3].startsAt.toISOString()).toBe("2026-06-29T09:00:00.000Z");
	});

	it("treats a slot starting exactly at now as started", () => {
		const now = new Date("2026-06-01T09:00:00Z");
		const result = generateOccurrences([monday], now);
		expect(result.map((o) => o.startsAt.toISOString())[0]).toBe("2026-06-08T09:00:00.000Z");
		expect(result).toHaveLength(4);
	});

	it("generates a slot later today and not on day 28", () => {
		const now = new Date("2026-06-01T08:59:00Z");
		const result = generateOccurrences([monday], now);
		expect(result).toHaveLength(4);
		expect(result[0].startsAt.toISOString()).toBe("2026-06-01T09:00:00.000Z");
		expect(result[3].startsAt.toISOString()).toBe("2026-06-22T09:00:00.000Z");
	});

	it("never starts at or after the same wall-clock moment 28 days later", () => {
		for (const hour of [0, 6, 9, 10, 12, 23]) {
			const now = new Date(Date.UTC(2026, 2, 20, hour, 15));
			const end = new Date(now.getTime() + SESSION_HORIZON_DAYS * DAY);
			for (const o of generateOccurrences(slots, now)) {
				// within 28 days of now plus the one-hour clock-change slack
				expect(o.startsAt.getTime()).toBeLessThan(end.getTime() + 60 * 60 * 1000);
				expect(o.startsAt.getTime()).toBeGreaterThan(now.getTime());
			}
		}
	});

	it("returns nothing for no slots", () => {
		expect(generateOccurrences([], new Date())).toEqual([]);
	});
});
