import { describe, expect, it } from "vitest";
import {
	cancelDialogBody,
	capacityHint,
	capacitySummary,
	dayTimeLabel,
	joinNames,
	longWhenLabel,
	plural,
	problemCopy,
	sessionContext,
	shortWhenLabel,
} from "@/lib/bookings/booking-copy";

// Sunday 20 December 2026, 10:00 to 11:00 GMT.
const START = new Date("2026-12-20T10:00:00Z");
const END = new Date("2026-12-20T11:00:00Z");

describe("plural", () => {
	it("uses the singular for 1 only", () => {
		expect(plural(1, "spot", "spots")).toBe("1 spot");
		expect(plural(0, "spot", "spots")).toBe("0 spots");
		expect(plural(2, "spot", "spots")).toBe("2 spots");
	});
});

describe("joinNames", () => {
	it("joins with commas and 'and'", () => {
		expect(joinNames([])).toBe("");
		expect(joinNames(["Biscuit"])).toBe("Biscuit");
		expect(joinNames(["Biscuit", "Juniper"])).toBe("Biscuit and Juniper");
		expect(joinNames(["A", "B", "C"])).toBe("A, B and C");
	});
});

describe("date labels", () => {
	it("builds the screen-reader and dialog context", () => {
		expect(sessionContext("Doga", START)).toBe("Doga, Sun 20 Dec at 10:00");
	});

	it("uses London time in summer", () => {
		expect(sessionContext("Doga", new Date("2026-07-05T09:00:00Z"))).toBe("Doga, Sun 5 Jul at 10:00");
	});

	it("builds the long, short and day-time labels", () => {
		expect(longWhenLabel(START, END)).toBe("Sunday 20 December, 10:00 to 11:00");
		expect(shortWhenLabel(START, END)).toBe("Sun 20 Dec, 10:00 to 11:00");
		expect(dayTimeLabel(START)).toBe("Sun 20 Dec, 10:00");
	});
});

describe("capacitySummary", () => {
	it("says dogs, or pairs when the owner joins", () => {
		expect(capacitySummary(6, 2, false)).toBe("6 dogs, 2 spots left");
		expect(capacitySummary(6, 2, true)).toBe("6 pairs, 2 spots left");
		expect(capacitySummary(1, 1, false)).toBe("1 dog, 1 spot left");
	});
});

describe("capacityHint", () => {
	it("is the static hint with nothing selected", () => {
		expect(capacityHint(3, 0)).toEqual({ kind: "hint", text: "3 spots left. Choose the dogs who are coming." });
		expect(capacityHint(1, 0)).toEqual({ kind: "hint", text: "1 spot left. Choose the dogs who are coming." });
	});

	it("says how many spots are used and left", () => {
		expect(capacityHint(3, 2)).toEqual({ kind: "hint", text: "2 spots of 3 will be used. 1 left after your booking." });
		expect(capacityHint(3, 3)).toEqual({ kind: "hint", text: "3 spots of 3 will be used. 0 left after your booking." });
		expect(capacityHint(3, 1)).toEqual({ kind: "hint", text: "1 spot of 3 will be used. 2 left after your booking." });
	});

	it("warns when more dogs are selected than there are spots", () => {
		expect(capacityHint(1, 2)).toEqual({
			kind: "warning",
			title: "Not enough spots for 2 dogs.",
			body: "This session has 1 spot left. Remove 1 dog from your selection, or choose another session.",
		});
		expect(capacityHint(2, 5)).toMatchObject({ kind: "warning", body: expect.stringContaining("Remove 3 dogs") });
	});
});

describe("problemCopy", () => {
	it("covers no dogs", () => {
		expect(problemCopy({ kind: "no-dogs" })).toEqual({
			tone: "error",
			title: "Choose at least one dog.",
			body: "Select the dogs who are coming to this session.",
		});
	});

	it("names N, M and K for too many dogs", () => {
		expect(problemCopy({ kind: "too-many", requested: 3, spotsLeft: 1 })).toEqual({
			tone: "error",
			title: "We cannot book 3 dogs.",
			body: "There is only 1 spot left. Remove 2 dogs from your selection or choose another session.",
		});
		expect(problemCopy({ kind: "too-many", requested: 4, spotsLeft: 2 }).body).toBe(
			"There are only 2 spots left. Remove 2 dogs from your selection or choose another session.",
		);
	});

	it("covers unbookable dogs, a full session and a started session", () => {
		expect(problemCopy({ kind: "unbookable" })).toEqual({
			tone: "error",
			title: "Some of these dogs can no longer be booked into this session.",
		});
		expect(problemCopy({ kind: "full" })).toEqual({
			tone: "error",
			title: "This session is full.",
			body: "There are no spots left. Another time may suit you.",
		});
		expect(problemCopy({ kind: "started" })).toEqual({
			tone: "info",
			title: "This session has already started.",
			body: "Choose a later session from the timetable.",
		});
	});
});

describe("cancelDialogBody", () => {
	it("says place for one dog", () => {
		expect(cancelDialogBody("Doga", START, ["Biscuit"])).toBe(
			"Doga, Sun 20 Dec at 10:00, for Biscuit. The place will be released. This cannot be undone, but you can book again if spots remain.",
		);
	});

	it("says places for several dogs", () => {
		expect(cancelDialogBody("Doga", START, ["Biscuit", "Juniper"])).toBe(
			"Doga, Sun 20 Dec at 10:00, for Biscuit and Juniper. The places will be released. This cannot be undone, but you can book again if spots remain.",
		);
	});
});
