import { describe, expect, it } from "vitest";
import { bookingFlashMessage, encodeBookingFlash } from "@/lib/bookings/flash";

const AT = "2026-12-20T10:00:00.000Z";

describe("bookingFlashMessage", () => {
	it("builds the booked message for one dog and for several", () => {
		expect(bookingFlashMessage(encodeBookingFlash({ kind: "booked", dogs: ["Biscuit"], className: "Doga", startsAt: AT }))).toEqual({
			tone: "success",
			title: "Booking confirmed.",
			body: "Biscuit is booked into Doga on Sun 20 Dec at 10:00. A confirmation is in the demo inbox.",
		});
		expect(
			bookingFlashMessage(encodeBookingFlash({ kind: "booked", dogs: ["Biscuit", "Juniper"], className: "Doga", startsAt: AT }))
				?.body,
		).toBe("Biscuit and Juniper are booked into Doga on Sun 20 Dec at 10:00. A confirmation is in the demo inbox.");
	});

	it("builds the cancelled message", () => {
		expect(bookingFlashMessage(encodeBookingFlash({ kind: "cancelled", className: "Doga", startsAt: AT }))).toEqual({
			tone: "success",
			title: "Booking cancelled.",
			body: "Doga, Sun 20 Dec at 10:00. A confirmation is in the demo inbox.",
		});
	});

	it("builds the already-cancelled and started infos", () => {
		expect(bookingFlashMessage(encodeBookingFlash({ kind: "already-cancelled" }))).toEqual({
			tone: "info",
			title: "This booking was already cancelled.",
		});
		expect(bookingFlashMessage(encodeBookingFlash({ kind: "started" }))).toEqual({
			tone: "info",
			title: "This session has already started.",
			body: "Choose a later session from the timetable.",
		});
	});

	it("gives two identical flashes different cookie values that read the same, with no body added", () => {
		const first = encodeBookingFlash({ kind: "left", dog: "Biscuit" });
		const second = encodeBookingFlash({ kind: "left", dog: "Biscuit" });
		expect(second).not.toBe(first);
		expect(bookingFlashMessage(second)).toEqual(bookingFlashMessage(first));
		expect(bookingFlashMessage(first)).toStrictEqual({ tone: "success", title: "Biscuit has left the waitlist." });
	});

	it("keeps names with angle brackets as plain text", () => {
		const message = bookingFlashMessage(encodeBookingFlash({ kind: "booked", dogs: ["<b>x</b>"], className: "Doga", startsAt: AT }));
		expect(message?.body).toContain("<b>x</b> is booked");
	});

	it.each([
		["undefined", undefined],
		["empty", ""],
		["not JSON", "{oops"],
		["null", "null"],
		["a string", JSON.stringify("booked")],
		["an unknown kind", JSON.stringify({ kind: "deleted" })],
		["booked with no dogs", JSON.stringify({ kind: "booked", dogs: [], className: "Doga", startsAt: AT })],
		["booked with 11 dogs", JSON.stringify({ kind: "booked", dogs: Array(11).fill("Rex"), className: "Doga", startsAt: AT })],
		["booked with a 31-character name", JSON.stringify({ kind: "booked", dogs: ["a".repeat(31)], className: "Doga", startsAt: AT })],
		["booked with a bad instant", JSON.stringify({ kind: "booked", dogs: ["Rex"], className: "Doga", startsAt: "tomorrow" })],
		["booked with an empty class name", JSON.stringify({ kind: "booked", dogs: ["Rex"], className: "", startsAt: AT })],
		["cancelled with no class", JSON.stringify({ kind: "cancelled", startsAt: AT })],
		["cancelled with a 101-character class", JSON.stringify({ kind: "cancelled", className: "a".repeat(101), startsAt: AT })],
	])("returns null for %s", (_label, value) => {
		expect(bookingFlashMessage(value)).toBeNull();
	});
});
