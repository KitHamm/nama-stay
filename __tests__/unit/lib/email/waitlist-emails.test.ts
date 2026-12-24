import { describe, expect, it } from "vitest";
import { bookingCancellationEmail } from "@/lib/email/booking-emails";
import { holdLapsedEmail, spotHeldEmail, studioCancellationEmail } from "@/lib/email/waitlist-emails";

// Monday 21 December 2026, 09:30 to 10:10 London. "now" is the day before.
const startsAt = new Date("2026-12-21T09:30:00Z");
const endsAt = new Date("2026-12-21T10:10:00Z");
const now = new Date("2026-12-20T12:00:00Z");
const deadline = new Date("2026-12-20T14:00:00Z");
const bookUrl = "https://example.test/book/s1";

const offer = (dogNames: string[], over: { deadline?: Date; now?: Date } = {}) =>
	spotHeldEmail({ dogNames, className: "Doga", instructorName: "Ines", startsAt, endsAt, deadline, bookUrl, now, ...over });

describe("spot held email", () => {
	it("words one dog's offer", () => {
		const email = offer(["Biscuit"]);
		expect(email.subject).toBe("A spot is held for Biscuit: Doga, Mon 21 Dec at 09:30");
		expect(email.paragraphs).toEqual([
			"Hello,",
			expect.stringMatching(
				/^A spot has opened in Doga with Ines on Monday,? 21 December.*09:30 to 10:10\. It is held for Biscuit until 14:00\.$/,
			),
			`Book or decline it here: ${bookUrl}`,
			"If you do nothing, it passes to the next dog in line.",
		]);
	});

	it("words several dogs' offer in the plural", () => {
		const email = offer(["Biscuit", "Juniper"]);
		expect(email.subject).toBe("Spots are held for Biscuit and Juniper: Doga, Mon 21 Dec at 09:30");
		expect(email.paragraphs[1]).toMatch(/^Spots have opened in Doga .*They are held for Biscuit and Juniper until 14:00\.$/);
		expect(email.paragraphs[2]).toBe(`Book or decline them here: ${bookUrl}`);
		expect(email.paragraphs[3]).toBe("If you do nothing, they pass to the next dog in line.");
	});

	it("adds the day to a deadline that isn't today", () => {
		expect(offer(["Biscuit"], { deadline: new Date("2026-12-21T00:30:00Z") }).paragraphs[1]).toContain("until 00:30 on Mon 21 Dec.");
	});

	it.each([
		["spring", "2027-03-28T00:30:00Z", "2027-03-28T02:30:00Z", "until 03:30."],
		["autumn", "2026-10-25T00:30:00Z", "2026-10-25T02:30:00Z", "until 02:30."],
	])("gives the London clock time across the %s clock change", (_label, from, to, expected) => {
		expect(offer(["Biscuit"], { now: new Date(from), deadline: new Date(to) }).paragraphs[1]).toContain(expected);
	});
});

describe("hold lapsed email", () => {
	const lapsed = (dogNames: string[]) => holdLapsedEmail({ dogNames, className: "Doga", startsAt, deadline, now });

	it("words one dog", () => {
		expect(lapsed(["Biscuit"])).toMatchObject({
			subject: "Hold ended: Doga, Mon 21 Dec at 09:30",
			paragraphs: [
				"Hello,",
				"The spot held for Biscuit was not claimed by 14:00, so it has been released.",
				"You can join the waitlist again if the session is still full.",
			],
		});
	});

	it("words several dogs", () => {
		expect(lapsed(["Biscuit", "Juniper"]).paragraphs[1]).toBe(
			"The spots held for Biscuit and Juniper were not claimed by 14:00, so they have been released.",
		);
	});
});

describe("cancelled by the studio email", () => {
	it("takes the cancellation subject and says the studio cancelled", () => {
		const email = studioCancellationEmail({ dogNames: ["Biscuit", "Juniper"], className: "Doga", startsAt });
		expect(email.subject).toBe(bookingCancellationEmail({ dogNames: ["Biscuit", "Juniper"], className: "Doga", startsAt }).subject);
		expect(email.paragraphs).toEqual([
			"Hello,",
			expect.stringMatching(
				/^The studio has cancelled your booking for Biscuit and Juniper in Doga on Monday,? 21 December.* at 09:30\.$/,
			),
			"You are welcome to book another session at any time.",
		]);
	});
});
