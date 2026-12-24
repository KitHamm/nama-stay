import { describe, expect, it } from "vitest";
import { holdDeadline, ownerPlaceOf, planSettlement, strongestPlace } from "@/lib/waitlist/waitlist-rules";

const NOW = new Date("2026-06-03T12:00:00Z");
const at = (minutes: number) => new Date(NOW.getTime() + minutes * 60_000);

describe("holdDeadline", () => {
	it("is two hours from now when the session is further off", () => {
		expect(holdDeadline(NOW, at(24 * 60))).toEqual(at(120));
	});

	it("is the session's start when that is sooner", () => {
		expect(holdDeadline(NOW, at(45))).toEqual(at(45));
		expect(holdDeadline(NOW, at(120))).toEqual(at(120));
	});
});

describe("planSettlement", () => {
	const waiting = (id: string) => ({ id, holdExpiresAt: null });
	const held = (id: string, minutes: number) => ({ id, holdExpiresAt: at(minutes) });
	const plan = (capacity: number, bookedDogs: number, entries: { id: string; holdExpiresAt: Date | null }[]) => {
		const { lapsed, offered } = planSettlement({ capacity, bookedDogs, entries, now: NOW });
		return { lapsed: lapsed.map((e) => e.id), offered: offered.map((e) => e.id) };
	};

	it("offers free spots to waiting dogs in line order, never more than are free", () => {
		expect(plan(4, 2, [waiting("a"), waiting("b"), waiting("c")])).toEqual({ lapsed: [], offered: ["a", "b"] });
	});

	it("counts live holds as taken", () => {
		expect(plan(3, 1, [held("h", 10), waiting("a"), waiting("b")])).toEqual({ lapsed: [], offered: ["a"] });
	});

	it("ends a hold at or past its deadline and offers its spot on", () => {
		expect(plan(1, 0, [held("h", 0), waiting("a")])).toEqual({ lapsed: ["h"], offered: ["a"] });
		expect(plan(1, 0, [held("h", -60), waiting("a")])).toEqual({ lapsed: ["h"], offered: ["a"] });
	});

	it("offers nothing when the session is full or over capacity", () => {
		expect(plan(2, 2, [waiting("a")]).offered).toEqual([]);
		expect(plan(2, 5, [waiting("a"), waiting("b")]).offered).toEqual([]);
		expect(plan(1, 1, [held("h", 10), waiting("a")])).toEqual({ lapsed: [], offered: [] });
	});

	it("ends a lapsed hold even when nobody is waiting", () => {
		expect(plan(2, 0, [held("h", -1)])).toEqual({ lapsed: ["h"], offered: [] });
	});

	it("does nothing with an empty line", () => {
		expect(plan(5, 0, [])).toEqual({ lapsed: [], offered: [] });
	});
});

describe("the owner's place", () => {
	it("is waiting, held until the deadline, or nothing from the deadline on", () => {
		expect(ownerPlaceOf({ holdExpiresAt: null }, NOW)).toEqual({ kind: "waiting" });
		expect(ownerPlaceOf({ holdExpiresAt: at(1) }, NOW)).toEqual({ kind: "held", until: at(1) });
		expect(ownerPlaceOf({ holdExpiresAt: NOW }, NOW)).toBeUndefined();
	});

	it("shows a hold over waiting, ignoring lapsed holds", () => {
		expect(strongestPlace([{ holdExpiresAt: null }, { holdExpiresAt: at(1) }], NOW)).toBe("held");
		expect(strongestPlace([{ holdExpiresAt: at(-1) }, { holdExpiresAt: null }], NOW)).toBe("waiting");
		expect(strongestPlace([{ holdExpiresAt: at(-1) }], NOW)).toBeUndefined();
		expect(strongestPlace([], NOW)).toBeUndefined();
	});
});
