import { describe, expect, it } from "vitest";
import { generateOccurrences, generatePastWeekOccurrences, upcomingOccurrences } from "@/lib/studio/generate-sessions";
import { resolveTemplateSlots } from "@/lib/studio/template";

const HOUR = 3_600_000;
const slot = (weekday: "MONDAY" | "WEDNESDAY", startTime: string) => ({ weekday, startTime, durationMinutes: 60 });

describe("generatePastWeekOccurrences", () => {
	// Wednesday 3 June 2026, 12:00 UTC = 13:00 BST.
	const NOW = new Date("2026-06-03T12:00:00Z");

	it("gives each slot exactly one occurrence, started before now and within seven days", () => {
		const slots = resolveTemplateSlots();
		const past = generatePastWeekOccurrences(slots, NOW);
		expect(past).toHaveLength(slots.length);
		expect(new Set(past.map((o) => o.slot.slug)).size).toBe(slots.length);
		for (const o of past) {
			expect(o.startsAt.getTime()).toBeLessThanOrEqual(NOW.getTime());
			expect(o.startsAt.getTime()).toBeGreaterThan(NOW.getTime() - 7 * 24 * HOUR - HOUR);
		}
	});

	it("is sorted by start time and ends each session after its duration", () => {
		const past = generatePastWeekOccurrences(resolveTemplateSlots(), NOW);
		for (let i = 1; i < past.length; i++) expect(past[i].startsAt.getTime()).toBeGreaterThanOrEqual(past[i - 1].startsAt.getTime());
		for (const o of past) expect(o.endsAt.getTime() - o.startsAt.getTime()).toBe(o.slot.durationMinutes * 60_000);
	});

	it("uses today's occurrence when it has started and the one a week ago when it has not", () => {
		const started = generatePastWeekOccurrences([slot("WEDNESDAY", "09:00")], NOW);
		expect(started.map((o) => o.startsAt.toISOString())).toEqual(["2026-06-03T08:00:00.000Z"]);
		const notYet = generatePastWeekOccurrences([slot("WEDNESDAY", "15:00")], NOW);
		expect(notYet.map((o) => o.startsAt.toISOString())).toEqual(["2026-05-27T14:00:00.000Z"]);
	});

	it("counts a session starting exactly now as started", () => {
		const exactly = generatePastWeekOccurrences([slot("WEDNESDAY", "13:00")], NOW);
		expect(exactly.map((o) => o.startsAt.toISOString())).toEqual(["2026-06-03T12:00:00.000Z"]);
		// And the upcoming generator then picks the one a week ahead, so nothing is in both.
		const upcoming = generateOccurrences([slot("WEDNESDAY", "13:00")], NOW);
		expect(upcoming.map((o) => o.startsAt.toISOString())).not.toContain("2026-06-03T12:00:00.000Z");
	});

	it("never overlaps the upcoming occurrences", () => {
		const slots = resolveTemplateSlots();
		const past = new Set(generatePastWeekOccurrences(slots, NOW).map((o) => `${o.slot.slug}|${o.startsAt.toISOString()}`));
		for (const o of generateOccurrences(slots, NOW)) expect(past.has(`${o.slot.slug}|${o.startsAt.toISOString()}`)).toBe(false);
	});

	it("keeps London wall-clock times across a clock change", () => {
		// Now Friday 3 April 2026 12:00Z (BST); the previous Monday 30 March is also BST, but Monday 23 March is not in range.
		const spring = generatePastWeekOccurrences([slot("MONDAY", "09:30")], new Date("2026-03-31T12:00:00Z"));
		expect(spring.map((o) => o.startsAt.toISOString())).toEqual(["2026-03-30T08:30:00.000Z"]);
		// Now Wednesday 1 April: the Monday seven days earlier window includes 30 March only. Cross the change with Sunday.
		const across = generatePastWeekOccurrences(
			[{ weekday: "MONDAY" as const, startTime: "09:30", durationMinutes: 60 }],
			new Date("2026-03-30T12:00:00Z"),
		);
		expect(across.map((o) => o.startsAt.toISOString())).toEqual(["2026-03-30T08:30:00.000Z"]);
	});

	it("has no occurrences for no slots", () => {
		expect(generatePastWeekOccurrences([], NOW)).toEqual([]);
	});
});

describe("upcomingOccurrences", () => {
	const CREATED = new Date("2026-06-03T12:00:00Z");

	it("equals the demo's window occurrences when now is the creation time", () => {
		const s = slot("MONDAY", "09:30");
		expect(upcomingOccurrences(s, CREATED, CREATED).map((o) => o.startsAt.toISOString())).toEqual(
			generateOccurrences([s], CREATED).map((o) => o.startsAt.toISOString()),
		);
	});

	it("drops occurrences that have already started, keeping the demo's window", () => {
		const s = slot("MONDAY", "09:30");
		const later = new Date("2026-06-15T12:00:00Z"); // after Monday 8 and 15 June sessions
		const result = upcomingOccurrences(s, CREATED, later).map((o) => o.startsAt.toISOString());
		expect(result).toEqual(["2026-06-22T08:30:00.000Z", "2026-06-29T08:30:00.000Z"]);
	});

	it("gives nothing once the window has passed", () => {
		expect(upcomingOccurrences(slot("MONDAY", "09:30"), CREATED, new Date("2026-08-01T00:00:00Z"))).toEqual([]);
	});
});
