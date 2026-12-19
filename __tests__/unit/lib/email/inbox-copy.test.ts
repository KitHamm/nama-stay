import { describe, expect, it } from "vitest";
import { formatAddress, inboxPreview, sentLabel } from "@/lib/email/inbox-copy";

describe("formatAddress", () => {
	it("writes 'Name <address>'", () => {
		expect(formatAddress({ name: "Demo dog owner", address: "owner.ab12@nama-stay.demo" })).toBe(
			"Demo dog owner <owner.ab12@nama-stay.demo>",
		);
	});
});

describe("inboxPreview", () => {
	it("uses the first line after the greeting", () => {
		expect(inboxPreview("Demo dog owner", ["Hello,", "Biscuit is booked.", "See you."])).toBe("To Demo dog owner. Biscuit is booked.");
	});
	it("falls back to the only line", () => {
		expect(inboxPreview("Pat", ["Just one line"])).toBe("To Pat. Just one line");
	});
	it("does not throw on no paragraphs", () => {
		expect(inboxPreview("Pat", [])).toBe("To Pat. ");
	});
});

describe("sentLabel", () => {
	it("is day, month and London time in winter", () => {
		expect(sentLabel(new Date("2026-12-19T14:05:00Z"))).toBe("19 Dec, 14:05");
	});
	it("shifts an hour in summer time", () => {
		expect(sentLabel(new Date("2026-07-12T09:05:00Z"))).toBe("12 Jul, 10:05");
	});
	it("uses the London date when UTC is still the day before", () => {
		expect(sentLabel(new Date("2026-07-12T23:30:00Z"))).toBe("13 Jul, 00:30");
	});
});
