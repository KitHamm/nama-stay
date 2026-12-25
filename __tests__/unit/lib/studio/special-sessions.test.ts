import { describe, expect, it, vi } from "vitest";
import { bookHref, bookSpecialPath, parseSpecialLink } from "@/lib/bookings/links";
import { addCalendarDays, calendarDateKey, dayOfWeek, formatLondonTime, londonDateOf } from "@/lib/dates/london-time";
import { templateSpecialOccurrence } from "@/lib/studio/generate-sessions";
import { sessionName, shownSessionName } from "@/lib/studio/session-name";
import { resolveTemplateSpecials, STUDIO_TEMPLATE } from "@/lib/studio/template";

vi.mock("server-only", () => ({}));

describe("the seeded special's date", () => {
	const [special] = resolveTemplateSpecials();

	// Every weekday of creation, across both clock changes, and late evenings that are already tomorrow in London.
	const moments = [
		...Array.from({ length: 7 }, (_, i) => new Date(Date.UTC(2026, 5, 1 + i, 12))),
		...Array.from({ length: 7 }, (_, i) => new Date(Date.UTC(2026, 9, 12 + i, 12))),
		...Array.from({ length: 7 }, (_, i) => new Date(Date.UTC(2027, 2, 15 + i, 12))),
		new Date("2026-06-06T23:30:00Z"),
		new Date("2026-06-07T23:30:00Z"),
	];

	it.each(moments)("is a Sunday 8 to 14 days ahead, 15:00 to 16:30 London, created %s", (now) => {
		const { startsAt, endsAt } = templateSpecialOccurrence(special, now);
		const date = londonDateOf(startsAt);
		expect(dayOfWeek(date)).toBe(0);
		const today = londonDateOf(now);
		const ahead = Array.from({ length: 30 }, (_, i) => calendarDateKey(addCalendarDays(today, i))).indexOf(calendarDateKey(date));
		expect(ahead).toBeGreaterThanOrEqual(8);
		expect(ahead).toBeLessThanOrEqual(14);
		expect(formatLondonTime(startsAt)).toBe("15:00");
		expect(formatLondonTime(endsAt)).toBe("16:30");
	});

	it("is The Long Lie Down as described, under a slug no weekly slot uses", () => {
		expect(STUDIO_TEMPLATE.specials).toHaveLength(1);
		expect(special).toMatchObject({
			title: "The Long Lie Down",
			note: "Ninety minutes, of which eighty are spent lying down. Blankets are provided. Snoring is permitted.",
			durationMinutes: 90,
			capacity: 8,
			targetSpotsLeft: 3,
			classType: { name: "Senior Dog Gentle Stretch" },
			instructor: { name: "Ravi Menon" },
		});
		expect(STUDIO_TEMPLATE.weeklySlots.map((slot) => slot.slug)).not.toContain(special.slug);
	});
});

describe("links to a special", () => {
	const session = { id: "s1", slotSlug: null, startsAt: new Date("2026-06-14T14:00:00Z"), special: { templateSlug: "long-lie-down" } };

	it("goes straight to the session when signed in, and by name through sign-in when signed out", () => {
		expect(bookHref(session, true)).toBe("/book/s1");
		const next = new URLSearchParams({ need: "owner", next: "/book?special=long-lie-down" });
		expect(bookHref(session, false)).toBe(`/sign-in?${next}`);
		expect(bookSpecialPath("long-lie-down")).toBe("/book?special=long-lie-down");
	});

	it.each([undefined, null, "", "nope", ["long-lie-down"], "tue-senior"])("reads no special from %s", (raw) => {
		expect(parseSpecialLink(raw)).toBeNull();
	});

	it("reads the template's special", () => {
		expect(parseSpecialLink("long-lie-down")).toBe("long-lie-down");
	});
});

describe("what a session is called", () => {
	it("is a special's title, otherwise the class type's name", () => {
		const classType = { name: "Doga" };
		expect(sessionName({ title: "Solstice", classType })).toBe("Solstice");
		expect(sessionName({ title: null, classType })).toBe("Doga");
		expect(shownSessionName({ special: { title: "Solstice" }, classType })).toBe("Solstice");
		expect(shownSessionName({ classType })).toBe("Doga");
	});
});
