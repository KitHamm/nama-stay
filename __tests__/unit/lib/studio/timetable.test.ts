import { describe, expect, it } from "vitest";
import {
	buildWeek,
	dayMonthLabel,
	resolveClassFilter,
	shortDateLabel,
	SPOTS_TONE,
	spotsLeft,
	spotsStatus,
	timetableHref,
} from "@/lib/studio/timetable";

const at = (iso: string) => ({ startsAt: new Date(iso) });
const keys = (week: ReturnType<typeof buildWeek<{ startsAt: Date }>>) => week.map((d) => d.key);

describe("buildWeek", () => {
	const NOW = new Date("2026-12-19T12:00:00Z"); // Saturday, GMT

	it("gives seven days with Today, Tomorrow, then weekday names", () => {
		const week = buildWeek([], NOW);
		expect(week.map((d) => d.heading)).toEqual(["Today", "Tomorrow", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday"]);
		expect(keys(week)).toEqual(["2026-12-19", "2026-12-20", "2026-12-21", "2026-12-22", "2026-12-23", "2026-12-24", "2026-12-25"]);
	});

	it("labels each day with its date and short date", () => {
		const week = buildWeek([], NOW);
		expect(week[0].dateLabel).toBe("19 Dec");
		expect(week[0].shortLabel).toBe("Sat 19 Dec");
		expect(week[2].shortLabel).toBe("Mon 21 Dec");
	});

	it("gives seven empty days for no sessions", () => {
		const week = buildWeek([], NOW);
		expect(week).toHaveLength(7);
		for (const day of week) expect(day.sessions).toEqual([]);
	});

	it("drops sessions that started at or before now, keeps those after", () => {
		const past = at("2026-12-19T11:59:59Z");
		const exact = at("2026-12-19T12:00:00Z");
		const next = at("2026-12-19T12:00:01Z");
		const week = buildWeek([past, exact, next], NOW);
		expect(week[0].sessions).toEqual([next]);
	});

	it("drops sessions after day seven and before today", () => {
		const week = buildWeek([at("2026-12-26T09:00:00Z"), at("2026-12-18T20:00:00Z")], new Date("2026-12-19T00:30:00Z"));
		expect(week.flatMap((d) => d.sessions)).toEqual([]);
	});

	it("keeps the order of sessions within a day", () => {
		const a = at("2026-12-20T15:00:00Z");
		const b = at("2026-12-20T09:00:00Z");
		const week = buildWeek([a, b], NOW);
		expect(week[1].sessions).toEqual([a, b]);
	});

	it("puts a session on its London date, not its UTC date, in summer", () => {
		const now = new Date("2026-07-10T12:00:00Z");
		const late = at("2026-07-10T23:30:00Z"); // 00:30 BST on 11 July
		const week = buildWeek([late], now);
		expect(week[0].sessions).toEqual([]);
		expect(week[1].key).toBe("2026-07-11");
		expect(week[1].sessions).toEqual([late]);
	});

	it("takes today from London time, not UTC", () => {
		const week = buildWeek([], new Date("2026-07-10T23:30:00Z")); // 00:30 BST on 11 July
		expect(week[0].key).toBe("2026-07-11");
	});

	it("keeps day boundaries right across the spring clock change (29 March 2026)", () => {
		const now = new Date("2026-03-27T12:00:00Z");
		const sat = at("2026-03-28T23:30:00Z"); // 23:30 GMT, 28 Mar
		const sunEarly = at("2026-03-29T00:30:00Z"); // 00:30 GMT, 29 Mar
		const sunLate = at("2026-03-29T22:30:00Z"); // 23:30 BST, 29 Mar
		const monEarly = at("2026-03-29T23:30:00Z"); // 00:30 BST, 30 Mar
		const week = buildWeek([sat, sunEarly, sunLate, monEarly], now);
		expect(keys(week)).toEqual(["2026-03-27", "2026-03-28", "2026-03-29", "2026-03-30", "2026-03-31", "2026-04-01", "2026-04-02"]);
		expect(week[1].sessions).toEqual([sat]);
		expect(week[2].sessions).toEqual([sunEarly, sunLate]);
		expect(week[3].sessions).toEqual([monEarly]);
	});

	it("keeps day boundaries right across the autumn clock change (25 October 2026)", () => {
		const now = new Date("2026-10-23T12:00:00Z");
		const sat = at("2026-10-24T22:30:00Z"); // 23:30 BST, 24 Oct
		const sunEarly = at("2026-10-24T23:30:00Z"); // 00:30 BST, 25 Oct
		const sunLate = at("2026-10-25T23:30:00Z"); // 23:30 GMT, 25 Oct
		const mon = at("2026-10-26T00:30:00Z"); // 00:30 GMT, 26 Oct
		const week = buildWeek([sat, sunEarly, sunLate, mon], now);
		expect(week[1].sessions).toEqual([sat]);
		expect(week[2].sessions).toEqual([sunEarly, sunLate]);
		expect(week[3].sessions).toEqual([mon]);
		expect(week[2].heading).toBe("Sunday");
	});

	it("includes the last minute of day seven and excludes the first of day eight", () => {
		const now = new Date("2026-03-27T12:00:00Z");
		const last = at("2026-04-02T22:59:00Z"); // 23:59 BST, 2 Apr
		const eighth = at("2026-04-02T23:00:00Z"); // 00:00 BST, 3 Apr
		const week = buildWeek([last, eighth], now);
		expect(week[6].sessions).toEqual([last]);
		expect(week.flatMap((d) => d.sessions)).not.toContain(eighth);
	});
});

describe("date labels", () => {
	it("formats day and month and the short date", () => {
		expect(dayMonthLabel({ year: 2026, month: 9, day: 1 })).toBe("1 Sep");
		expect(shortDateLabel({ year: 2026, month: 12, day: 19 })).toBe("Sat 19 Dec");
	});
});

describe("spotsLeft", () => {
	it("is capacity minus booked dogs", () => expect(spotsLeft(8, 3)).toBe(5));
	it("is the capacity with no bookings", () => expect(spotsLeft(6, 0)).toBe(6));
	it("is never below 0", () => expect(spotsLeft(4, 9)).toBe(0));
});

describe("spotsStatus", () => {
	it.each([
		[8, "open", "8 spots left"],
		[3, "open", "3 spots left"],
		[2, "almost", "Only 2 left"],
		[1, "almost", "Only 1 left"],
		[0, "full", "Full"],
		[-1, "full", "Full"],
	] as const)("for %i left is %s: %s", (left, status, label) => {
		expect(spotsStatus(left)).toEqual({ status, label });
	});
});

describe("resolveClassFilter", () => {
	const slugs = ["puppy-flow", "doga"];
	it("keeps a known slug", () => expect(resolveClassFilter("doga", slugs)).toBe("doga"));
	it("trims a known slug", () => expect(resolveClassFilter(" doga ", slugs)).toBe("doga"));
	it.each([undefined, null, "", "   ", "nope", "DOGA"])("gives null for %j", (raw) => {
		expect(resolveClassFilter(raw, slugs)).toBeNull();
	});
	it("reads a single-item array", () => expect(resolveClassFilter(["doga"], slugs)).toBe("doga"));
	it("gives null for a repeated param", () => expect(resolveClassFilter(["puppy-flow", "doga"], slugs)).toBeNull());
	it("gives null for an empty array", () => expect(resolveClassFilter([], slugs)).toBeNull());
	it("gives null for a slug from another demo session's list", () => {
		expect(resolveClassFilter("other-demo-class", slugs)).toBeNull();
	});
	it("gives null when the visitor has no class types", () => expect(resolveClassFilter("doga", [])).toBeNull());
});

describe("timetableHref", () => {
	it("is the plain path for null and empty", () => {
		expect(timetableHref(null)).toBe("/timetable");
		expect(timetableHref("")).toBe("/timetable");
	});
	it("adds the class param for a slug", () => expect(timetableHref("puppy-flow")).toBe("/timetable?class=puppy-flow"));
	it("encodes the slug", () => expect(timetableHref("a b&c")).toBe("/timetable?class=a%20b%26c"));
});

describe("SPOTS_TONE", () => {
	it("maps open to brand, almost to warning and full to muted", () => {
		expect(SPOTS_TONE).toEqual({ open: "brand", almost: "warning", full: "muted" });
	});
});
