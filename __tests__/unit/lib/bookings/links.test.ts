import { describe, expect, it } from "vitest";
import { bookHref, bookSessionPath, bookSlotPath, parseSlotLink } from "@/lib/bookings/links";

const AT = new Date("2026-12-22T09:30:00.000Z");

describe("bookSessionPath", () => {
	it("is /book/<id>, encoded", () => {
		expect(bookSessionPath("abc")).toBe("/book/abc");
		expect(bookSessionPath("a/b?c")).toBe("/book/a%2Fb%3Fc");
	});
});

describe("bookHref", () => {
	const session = { id: "s1", slotSlug: "tue-senior", startsAt: AT };

	it("links to the session by id when signed in", () => {
		expect(bookHref(session, true)).toBe("/book/s1");
	});

	it("goes to sign-in as owner with the slot link as the return path when signed out", () => {
		const url = new URL(bookHref(session, false), "http://x");
		expect(url.pathname).toBe("/sign-in");
		expect(url.searchParams.get("need")).toBe("owner");
		expect(url.searchParams.get("next")).toBe(bookSlotPath("tue-senior", AT));
		expect(url.searchParams.get("next")).toBe("/book?slot=tue-senior&at=2026-12-22T09%3A30%3A00.000Z");
	});
});

describe("parseSlotLink", () => {
	it("round-trips what bookSlotPath writes", () => {
		const query = new URL(bookSlotPath("tue-senior", AT), "http://x").searchParams;
		const parsed = parseSlotLink(query.get("slot"), query.get("at"));
		expect(parsed).toEqual({ slotSlug: "tue-senior", startsAt: AT });
	});

	it.each([
		["an unknown slug", "nope", AT.toISOString()],
		["a missing slug", undefined, AT.toISOString()],
		["a missing instant", "tue-senior", undefined],
		["a repeated slug", ["tue-senior", "tue-senior"], AT.toISOString()],
		["a repeated instant", "tue-senior", [AT.toISOString(), AT.toISOString()]],
		["a malformed instant", "tue-senior", "not-a-date"],
		["an empty instant", "tue-senior", ""],
		["a date without milliseconds", "tue-senior", "2026-12-22T09:30:00Z"],
		["a date only", "tue-senior", "2026-12-22"],
		["an offset instant", "tue-senior", "2026-12-22T09:30:00.000+00:00"],
		["an impossible date", "tue-senior", "2026-13-40T09:30:00.000Z"],
	])("returns null for %s", (_label, slot, at) => {
		expect(parseSlotLink(slot, at)).toBeNull();
	});
});
