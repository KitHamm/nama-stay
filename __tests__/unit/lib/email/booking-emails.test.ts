import { describe, expect, it } from "vitest";
import { bookingCancellationEmail, bookingConfirmationEmail } from "@/lib/email/booking-emails";

const ACCOUNT_URL = "https://nama-stay.kitmakesthings.com/account";
const SIGN_OFF = "Nama-Stay (a fictional studio)";

const base = {
	dogNames: ["Biscuit"],
	className: "Puppy Flow",
	ownerAttends: false,
	instructorName: "Asha Rao",
	// Sunday 20 December 2026, GMT
	startsAt: new Date("2026-12-20T10:00:00Z"),
	endsAt: new Date("2026-12-20T11:00:00Z"),
	accountUrl: ACCOUNT_URL,
};

describe("bookingConfirmationEmail", () => {
	it("builds the subject, every paragraph and the sign-off for one dog in a non-Doga class", () => {
		expect(bookingConfirmationEmail(base)).toEqual({
			subject: "Booking confirmed: Puppy Flow, Sun 20 Dec at 10:00",
			paragraphs: [
				"Hello,",
				"Biscuit is booked into Puppy Flow with Asha Rao on Sunday 20 December, 10:00 to 11:00.",
				"You can wait beside the mat. No treats during the poses.",
				`You can cancel from My bookings until the session starts: ${ACCOUNT_URL}`,
				"See you on the mat.",
			],
			signOff: SIGN_OFF,
		});
	});

	it("says 'are' and joins several dogs as 'A, B and C'", () => {
		const email = bookingConfirmationEmail({ ...base, dogNames: ["A", "B", "C"] });
		expect(email.paragraphs[1]).toBe("A, B and C are booked into Puppy Flow with Asha Rao on Sunday 20 December, 10:00 to 11:00.");
		expect(bookingConfirmationEmail({ ...base, dogNames: ["A", "B"] }).paragraphs[1]).toMatch(/^A and B are booked/);
	});

	it("tells the owner of a Doga class that they join in", () => {
		const email = bookingConfirmationEmail({ ...base, ownerAttends: true, className: "Doga" });
		expect(email.paragraphs[2]).toBe("This is a Doga class. You join in. Bring a mat or borrow one of ours.");
		expect(email.paragraphs.join(" ")).not.toContain("wait beside the mat");
	});

	it("shows London times either side of the March clock change", () => {
		const before = bookingConfirmationEmail({
			...base,
			startsAt: new Date("2026-03-28T10:00:00Z"),
			endsAt: new Date("2026-03-28T11:00:00Z"),
		});
		const after = bookingConfirmationEmail({
			...base,
			startsAt: new Date("2026-03-29T09:00:00Z"),
			endsAt: new Date("2026-03-29T10:00:00Z"),
		});
		expect(before.subject).toBe("Booking confirmed: Puppy Flow, Sat 28 Mar at 10:00");
		expect(after.subject).toBe("Booking confirmed: Puppy Flow, Sun 29 Mar at 10:00");
		expect(after.paragraphs[1]).toContain("Sunday 29 March, 10:00 to 11:00.");
	});
});

describe("bookingCancellationEmail", () => {
	it("builds the subject, every paragraph and the sign-off", () => {
		expect(bookingCancellationEmail({ dogNames: ["Biscuit"], className: "Puppy Flow", startsAt: base.startsAt })).toEqual({
			subject: "Booking cancelled: Puppy Flow, Sun 20 Dec at 10:00",
			paragraphs: [
				"Hello,",
				"Your booking for Biscuit in Puppy Flow on Sunday 20 December at 10:00 has been cancelled.",
				"The places are available to other owners again.",
				"You are welcome to book another session at any time.",
			],
			signOff: SIGN_OFF,
		});
	});

	it("joins several dogs the same way and uses London time in summer", () => {
		const email = bookingCancellationEmail({
			dogNames: ["A", "B", "C"],
			className: "Doga",
			startsAt: new Date("2026-07-12T09:00:00Z"),
		});
		expect(email.subject).toBe("Booking cancelled: Doga, Sun 12 Jul at 10:00");
		expect(email.paragraphs[1]).toBe("Your booking for A, B and C in Doga on Sunday 12 July at 10:00 has been cancelled.");
	});
});
