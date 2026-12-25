import { describe, expect, it } from "vitest";
import {
	adminWeekHref,
	buildAdminWeek,
	mondayOf,
	parseWeekKey,
	resolveAdminWeek,
	weekBounds,
	weekLabel,
	weekWithinRange,
} from "@/lib/admin/week";

// Wednesday 23 Dec 2026, midday London (GMT).
const NOW = new Date("2026-12-23T12:00:00Z");
const d = (year: number, month: number, day: number) => ({ year, month, day });

describe("parseWeekKey", () => {
	it("accepts a Monday", () => {
		expect(parseWeekKey("2026-12-21")).toEqual(d(2026, 12, 21));
	});
	it.each(["2026-12-22", "2026-12-20", "2026-12-27"])("rejects %s, not a Monday", (key) => {
		expect(parseWeekKey(key)).toBeNull();
	});
	it.each(["2026-02-30", "2026-13-01", "2026-00-10", "2026-12-32"])("rejects the impossible date %s", (key) => {
		expect(parseWeekKey(key)).toBeNull();
	});
	it.each([undefined, null, 5, ["2026-12-21"], "", "junk", "2026-12-21x", " 2026-12-21", "21-12-2026", "2026-1-5"])(
		"rejects %j",
		(value) => {
			expect(parseWeekKey(value)).toBeNull();
		},
	);
});

describe("mondayOf and weekLabel", () => {
	it("finds the Monday of any day in the Monday-to-Sunday week", () => {
		expect(mondayOf(d(2026, 12, 21))).toEqual(d(2026, 12, 21));
		expect(mondayOf(d(2026, 12, 23))).toEqual(d(2026, 12, 21));
		expect(mondayOf(d(2026, 12, 27))).toEqual(d(2026, 12, 21));
		expect(mondayOf(d(2026, 12, 28))).toEqual(d(2026, 12, 28));
	});
	it("labels the range", () => {
		expect(weekLabel(d(2026, 12, 21))).toBe("21 Dec to 27 Dec");
	});
	it("builds the page link", () => {
		expect(adminWeekHref(d(2026, 12, 28))).toBe("/admin?week=2026-12-28");
	});
});

describe("resolveAdminWeek", () => {
	const range = { first: new Date("2026-12-16T10:00:00Z"), last: new Date("2027-01-13T10:00:00Z") };

	it("falls back to the current week with no or a bad request", () => {
		for (const raw of [undefined, "junk", "2026-12-22", ["2026-12-21", "2026-12-28"]]) {
			expect(resolveAdminWeek(raw, NOW, range).start).toEqual(d(2026, 12, 21));
		}
	});
	it("gives Previous and Next inside the range", () => {
		const week = resolveAdminWeek(undefined, NOW, range);
		expect(week.previousHref).toBe("/admin?week=2026-12-14");
		expect(week.nextHref).toBe("/admin?week=2026-12-28");
		expect(week.label).toBe("21 Dec to 27 Dec");
	});
	it("honours a requested week inside the range", () => {
		expect(resolveAdminWeek("2026-12-28", NOW, range).start).toEqual(d(2026, 12, 28));
	});
	it("has no Previous at the first week and no Next at the last week", () => {
		const first = resolveAdminWeek("2026-12-14", NOW, range);
		expect(first.previousHref).toBeNull();
		expect(first.nextHref).not.toBeNull();
		const last = resolveAdminWeek("2027-01-11", NOW, range);
		expect(last.nextHref).toBeNull();
		expect(last.previousHref).not.toBeNull();
	});
	it("ignores a week outside the range", () => {
		expect(resolveAdminWeek("2026-11-30", NOW, range).start).toEqual(d(2026, 12, 21));
		expect(resolveAdminWeek("2027-02-01", NOW, range).start).toEqual(d(2026, 12, 21));
	});
	it("always includes the current week even when the sessions all lie elsewhere", () => {
		const later = { first: new Date("2027-01-05T10:00:00Z"), last: new Date("2027-01-20T10:00:00Z") };
		const week = resolveAdminWeek(undefined, NOW, later);
		expect(week.start).toEqual(d(2026, 12, 21));
		expect(week.previousHref).toBeNull();
		expect(week.nextHref).not.toBeNull();
	});
	it("has no links when there are no sessions", () => {
		const week = resolveAdminWeek("2026-12-28", NOW, null);
		expect(week.start).toEqual(d(2026, 12, 21));
		expect(week.previousHref).toBeNull();
		expect(week.nextHref).toBeNull();
	});
});

describe("weekBounds and buildAdminWeek", () => {
	it("runs from London midnight on Monday to London midnight on the next Monday", () => {
		const { from, to } = weekBounds(d(2026, 12, 21));
		expect(from.toISOString()).toBe("2026-12-21T00:00:00.000Z");
		expect(to.toISOString()).toBe("2026-12-28T00:00:00.000Z");
	});
	it("is an hour off UTC in summer", () => {
		const { from } = weekBounds(d(2026, 6, 1));
		expect(from.toISOString()).toBe("2026-05-31T23:00:00.000Z");
	});
	it("is 167 or 169 hours long across a clock change", () => {
		const spring = weekBounds(d(2026, 3, 23)); // clocks go forward on 29 March
		expect((spring.to.getTime() - spring.from.getTime()) / 3_600_000).toBe(167);
		const autumn = weekBounds(d(2026, 10, 26)); // and back on 25 October is the week before; use the 19th
		expect((autumn.to.getTime() - autumn.from.getTime()) / 3_600_000).toBe(168);
		const autumnWeek = weekBounds(d(2026, 10, 19));
		expect((autumnWeek.to.getTime() - autumnWeek.from.getTime()) / 3_600_000).toBe(169);
	});

	it("groups sessions into seven labelled London days, Monday first", () => {
		const sessions = [
			{ id: "a", startsAt: new Date("2026-12-21T09:00:00Z") },
			{ id: "b", startsAt: new Date("2026-12-21T18:00:00Z") },
			{ id: "c", startsAt: new Date("2026-12-27T23:30:00Z") },
		];
		const days = buildAdminWeek(sessions, d(2026, 12, 21));
		expect(days).toHaveLength(7);
		expect(days.map((day) => day.label)).toEqual([
			"Mon 21 Dec",
			"Tue 22 Dec",
			"Wed 23 Dec",
			"Thu 24 Dec",
			"Fri 25 Dec",
			"Sat 26 Dec",
			"Sun 27 Dec",
		]);
		expect(days[0].sessions.map((s) => s.id)).toEqual(["a", "b"]);
		expect(days[1].sessions).toEqual([]);
		expect(days[6].sessions.map((s) => s.id)).toEqual(["c"]);
	});

	it("groups by London time, not UTC, in summer", () => {
		// 23:30 UTC on Sunday 7 June is 00:30 Monday 8 June in London.
		const days = buildAdminWeek([{ startsAt: new Date("2026-06-07T23:30:00Z") }], d(2026, 6, 8));
		expect(days[0].sessions).toHaveLength(1);
		const previous = buildAdminWeek([{ startsAt: new Date("2026-06-07T23:30:00Z") }], d(2026, 6, 1));
		expect(previous.flatMap((day) => day.sessions)).toHaveLength(0);
	});

	it("groups across a clock change", () => {
		// Monday 30 March 08:30 UTC is 09:30 BST; Sunday 29 March 00:30 UTC is 00:30 GMT, before the change at 01:00.
		const days = buildAdminWeek(
			[{ startsAt: new Date("2026-03-30T08:30:00Z") }, { startsAt: new Date("2026-03-29T12:00:00Z") }],
			d(2026, 3, 23),
		);
		expect(days[6].sessions).toHaveLength(1);
		const next = buildAdminWeek([{ startsAt: new Date("2026-03-30T08:30:00Z") }], d(2026, 3, 30));
		expect(next[0].sessions).toHaveLength(1);
	});
});

describe("weekWithinRange", () => {
	const bounds = { from: new Date("2026-12-21T00:00:00Z"), to: new Date("2026-12-28T00:00:00Z") };

	it("gives null when the demo has no sessions", () => {
		expect(weekWithinRange(bounds, null)).toBeNull();
	});

	it("gives null for a week wholly before the range", () => {
		const range = { first: new Date("2027-01-04T10:00:00Z"), last: new Date("2027-01-10T10:00:00Z") };
		expect(weekWithinRange(bounds, range)).toBeNull();
	});

	it("gives null for a week wholly after the range", () => {
		const range = { first: new Date("2026-12-01T10:00:00Z"), last: new Date("2026-12-10T10:00:00Z") };
		expect(weekWithinRange(bounds, range)).toBeNull();
	});

	it("clips a partly overlapping week to the range edges", () => {
		const range = { first: new Date("2026-12-23T09:00:00Z"), last: new Date("2026-12-25T17:00:00Z") };
		expect(weekWithinRange(bounds, range)).toEqual({
			from: range.first,
			to: new Date(range.last.getTime() + 1),
		});
	});

	it("keeps the week's own bounds when the range covers them", () => {
		const range = { first: new Date("2026-12-01T00:00:00Z"), last: new Date("2027-02-01T00:00:00Z") };
		expect(weekWithinRange(bounds, range)).toEqual(bounds);
	});

	it("keeps a session exactly at range.last, the end being last plus 1ms", () => {
		const range = { first: new Date("2026-12-01T00:00:00Z"), last: new Date("2026-12-24T10:00:00Z") };
		const result = weekWithinRange(bounds, range);
		expect(result?.to.getTime()).toBe(range.last.getTime() + 1);
		expect(result!.from.getTime() <= range.last.getTime() && range.last.getTime() < result!.to.getTime()).toBe(true);
	});
});
