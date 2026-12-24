import { describe, expect, it } from "vitest";
import { adminCancelDialogBody, bookingCancelledMessage, capacityBelowBookedMessage, countsAsBooked } from "@/lib/admin/studio-rules";
import { deadlineLabel, dogUnavailableReason, problemCopy } from "@/lib/bookings/booking-copy";
import { bookingFlashMessage, encodeBookingFlash, type BookingFlash } from "@/lib/bookings/flash";

const NOW = new Date("2026-12-19T12:00:00Z");

describe("deadlineLabel", () => {
	it("is the London time alone today, and names the day otherwise", () => {
		expect(deadlineLabel(new Date("2026-12-19T16:30:00Z"), NOW)).toBe("16:30");
		expect(deadlineLabel(new Date("2026-12-20T00:30:00Z"), NOW)).toBe("00:30 on Sun 20 Dec");
	});

	it("goes by the London day, not the UTC one, in summer time", () => {
		// 23:30 UTC on 3 June is 00:30 on 4 June in London.
		expect(deadlineLabel(new Date("2026-06-03T23:30:00Z"), new Date("2026-06-03T22:00:00Z"))).toBe("00:30 on Thu 4 Jun");
		expect(deadlineLabel(new Date("2026-06-04T00:30:00Z"), new Date("2026-06-03T23:30:00Z"))).toBe("01:30");
	});
});

describe("waitlist flashes", () => {
	const message = (flash: BookingFlash) => bookingFlashMessage(encodeBookingFlash(flash));

	it.each<[BookingFlash, string, "success" | "info"]>([
		[{ kind: "joined", dogs: ["Biscuit"] }, "Biscuit is on the waitlist.", "success"],
		[{ kind: "joined", dogs: ["Biscuit", "Juniper"] }, "Biscuit and Juniper are on the waitlist.", "success"],
		[{ kind: "declined", spots: 1 }, "You have given up the spot.", "success"],
		[{ kind: "declined", spots: 2 }, "You have given up the spots.", "success"],
		[{ kind: "left", dog: "Biscuit" }, "Biscuit has left the waitlist.", "success"],
		[{ kind: "not-waiting" }, "This was already removed from the waitlist.", "info"],
	])("shows %o", (flash, title, tone) => {
		expect(message(flash)).toEqual({ title, tone });
	});

	it.each([
		['{"kind":"joined","dogs":[]}'],
		['{"kind":"joined","dogs":[""]}'],
		[JSON.stringify({ kind: "joined", dogs: Array(11).fill("Rex") })],
		[JSON.stringify({ kind: "joined", dogs: ["x".repeat(500)] })],
		['{"kind":"declined","spots":0}'],
		['{"kind":"declined","spots":1.5}'],
		['{"kind":"declined","spots":11}'],
		['{"kind":"left"}'],
		['{"kind":"left","dog":3}'],
		["not json"],
	])("shows nothing for a tampered cookie %s", (value) => {
		expect(bookingFlashMessage(value)).toBeNull();
	});
});

describe("waitlist refusals and reasons", () => {
	it("says why each problem happened", () => {
		expect(problemCopy({ kind: "spots-open" }).title).toBe("A spot is available. You can book now.");
		expect(problemCopy({ kind: "hold-ended" }).title).toBe("This hold has ended.");
	});

	it("says why a dog can't be ticked", () => {
		expect(dogUnavailableReason({ alreadyBooked: true })).toBe("Already booked in this session");
		expect(dogUnavailableReason({ alreadyBooked: false, place: { kind: "waiting" } })).toBe("Already on the waitlist");
		expect(dogUnavailableReason({ alreadyBooked: false })).toBeUndefined();
	});
});

describe("admin wording", () => {
	it("adds the hold to the cancelled message only when a spot was offered", () => {
		expect(bookingCancelledMessage(undefined, NOW)).toBe("Booking cancelled.");
		expect(bookingCancelledMessage({ dogNames: ["Biscuit"], deadline: new Date("2026-12-19T16:30:00Z") }, NOW)).toBe(
			"Booking cancelled. A spot is held for Biscuit until 16:30.",
		);
	});

	it("names the owner and every dog in the cancel dialog", () => {
		const body = adminCancelDialogBody("Ada", ["Biscuit", "Juniper"]);
		expect(body).toContain("Ada");
		expect(body).toContain("Biscuit and Juniper");
	});

	it("words the capacity refusal with and without held spots", () => {
		const startsAt = new Date("2026-12-25T18:00:00Z");
		expect(capacityBelowBookedMessage(startsAt, 5)).toBe("Fri 25 Dec, 18:00 has 5 dogs booked; capacity can't go below 5.");
		expect(capacityBelowBookedMessage(startsAt, 4, 2)).toBe("Fri 25 Dec, 18:00 has 6 spots booked or held; capacity can't go below 6.");
		expect(capacityBelowBookedMessage(startsAt, 0, 1)).toBe("Fri 25 Dec, 18:00 has 1 spot booked or held; capacity can't go below 1.");
	});

	it("counts a session with only a waitlist as booked", () => {
		expect(countsAsBooked({ bookingDogs: 0, waitlistEntries: 1 })).toBe(true);
		expect(countsAsBooked({ bookingDogs: 1, waitlistEntries: 0 })).toBe(true);
		expect(countsAsBooked({ bookingDogs: 0, waitlistEntries: 0 })).toBe(false);
	});
});
