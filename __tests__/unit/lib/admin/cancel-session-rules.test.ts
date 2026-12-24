import { describe, expect, it } from "vitest";
import { cancelSessionDialogBody, keptBySlotEdit, MAX_CANCELLED_SESSIONS, splitForSlotEdit } from "@/lib/admin/studio-rules";
import { problemCopy } from "@/lib/bookings/booking-copy";
import { bookingStatus } from "@/lib/bookings/booking-rules";
import { bookingFlashMessage, encodeBookingFlash } from "@/lib/bookings/flash";
import { sessionCancelledEmail } from "@/lib/email/booking-emails";

// Sunday 20 December 2026, 10:00 GMT.
const START = new Date("2026-12-20T10:00:00Z");

describe("cancelSessionDialogBody", () => {
	it.each([
		[5, 2, "5 dogs are booked and 2 are on the waitlist."],
		[1, 1, "1 dog is booked and 1 is on the waitlist."],
		[5, 0, "5 dogs are booked."],
		[1, 0, "1 dog is booked."],
		[0, 2, "2 dogs are on the waitlist."],
		[0, 1, "1 dog is on the waitlist."],
		[0, 0, "Nobody is booked."],
	])("with %i booked and %i waiting says %s", (booked, waiting, counts) => {
		expect(cancelSessionDialogBody("Doga", START, booked, waiting)).toBe(`Doga, Sun 20 Dec at 10:00. ${counts} This cannot be undone.`);
	});

	it("shows London time in summer", () => {
		expect(cancelSessionDialogBody("Doga", new Date("2026-07-19T09:00:00Z"), 0, 0)).toContain("Sun 19 Jul at 10:00");
	});
});

describe("keptBySlotEdit", () => {
	const session = (cancelledAt: Date | null, bookingDogs = 0, waitlistEntries = 0) => ({
		cancelledAt,
		_count: { bookingDogs, waitlistEntries },
	});

	it("keeps a cancelled session even when empty, and a booked or waitlisted one", () => {
		expect(keptBySlotEdit(session(START))).toBe(true);
		expect(keptBySlotEdit(session(null, 1))).toBe(true);
		expect(keptBySlotEdit(session(null, 0, 1))).toBe(true);
		expect(keptBySlotEdit(session(null))).toBe(false);
	});

	it("limits a demo to 200 cancelled sessions", () => {
		expect(MAX_CANCELLED_SESSIONS).toBe(200);
	});
});

describe("splitForSlotEdit", () => {
	const session = (id: string, cancelledAt: Date | null, bookingDogs = 0, waitlistEntries = 0) => ({
		id,
		cancelledAt,
		_count: { bookingDogs, waitlistEntries },
	});

	it("keeps cancelled, booked and waitlisted sessions, replaces the rest, and counts only running ones as booked", () => {
		const sessions = [
			session("empty", null),
			session("cancelled-empty", START),
			session("cancelled-booked", START, 2),
			session("booked", null, 1),
			session("waitlisted", null, 0, 1),
		];
		const split = splitForSlotEdit(sessions);
		expect(split.kept).toEqual(sessions.slice(1));
		expect(split.replaceableIds).toEqual(["empty"]);
		expect(split.bookedKept).toBe(2);
	});

	it("gives nothing for no upcoming sessions", () => {
		expect(splitForSlotEdit([])).toEqual({ kept: [], replaceableIds: [], bookedKept: 0 });
	});
});

describe("the owner's cancelled states", () => {
	it("puts cancelled ahead of started, no dogs and full", () => {
		const now = new Date("2026-12-21T00:00:00Z");
		expect(bookingStatus({ startsAt: START, spotsLeft: 0, dogCount: 0, now, cancelled: true })).toBe("cancelled");
		expect(bookingStatus({ startsAt: START, spotsLeft: 0, dogCount: 0, now })).toBe("started");
	});

	it("words the refusal and the flash", () => {
		expect(problemCopy({ kind: "cancelled" })).toEqual({ tone: "info", title: "This session has been cancelled." });
		expect(bookingFlashMessage(encodeBookingFlash({ kind: "session-cancelled" }))).toEqual({
			tone: "info",
			title: "This session has been cancelled.",
			body: "The studio cancelled it.",
		});
	});
});

describe("sessionCancelledEmail", () => {
	const base = { className: "Doga", startsAt: START, bookedDogNames: ["Biscuit"], waitlistDogNames: ["Juniper"] };

	it("builds the described email", () => {
		expect(sessionCancelledEmail(base)).toEqual({
			subject: "Session cancelled: Doga, Sun 20 Dec at 10:00",
			paragraphs: [
				"Hello,",
				"The studio has cancelled Doga on Sunday 20 December at 10:00, so your booking for Biscuit is cancelled.",
				"Juniper has been taken off the waitlist.",
				"You are welcome to book another session at any time.",
			],
			signOff: "Nama-Stay (a fictional studio)",
		});
	});

	it("leaves out the waitlist sentence when nobody was waiting", () => {
		expect(sessionCancelledEmail({ ...base, waitlistDogNames: [] }).paragraphs).toHaveLength(3);
	});

	it("names three dogs as a list", () => {
		const names = ["Biscuit", "Juniper", "Mochi"];
		const paragraphs = sessionCancelledEmail({ ...base, bookedDogNames: [], waitlistDogNames: names }).paragraphs;
		expect(paragraphs[1]).toBe("The studio has cancelled Doga on Sunday 20 December at 10:00.");
		expect(paragraphs[2]).toBe("Biscuit, Juniper and Mochi have been taken off the waitlist.");
	});
});
