import { describe, expect, it } from "vitest";
import {
	capacityBelowBookedMessage,
	endsByMidnight,
	slotAddedMessage,
	slotRemovedMessage,
	slotSavedMessage,
} from "@/lib/admin/studio-rules";

describe("endsByMidnight", () => {
	it("allows an end at 23:59 or earlier", () => {
		expect(endsByMidnight("21:00", 175)).toBe(true);
	});
	it("refuses an end at midnight or after", () => {
		expect(endsByMidnight("21:00", 180)).toBe(false); // would end at 00:00, the next day
		expect(endsByMidnight("22:30", 180)).toBe(false);
	});
	it("allows ordinary classes", () => {
		expect(endsByMidnight("06:00", 60)).toBe(true);
		expect(endsByMidnight("18:00", 90)).toBe(true);
	});
	it("allows an end exactly at 23:59", () => {
		expect(endsByMidnight("20:59", 180)).toBe(true);
	});
});

describe("capacityBelowBookedMessage", () => {
	it("names the session and count as in the description", () => {
		expect(capacityBelowBookedMessage(new Date("2026-12-25T18:00:00Z"), 5)).toBe(
			"Fri 25 Dec, 18:00 has 5 dogs booked; capacity can't go below 5.",
		);
	});
	it("says 1 dog for one", () => {
		expect(capacityBelowBookedMessage(new Date("2026-12-25T18:00:00Z"), 1)).toContain("has 1 dog booked; capacity can't go below 1.");
	});
	it("uses London time in summer", () => {
		expect(capacityBelowBookedMessage(new Date("2026-06-26T17:00:00Z"), 2)).toContain("Fri 26 Jun, 18:00");
	});
});

describe("flash messages", () => {
	it("slot added counts sessions", () => {
		expect(slotAddedMessage(4)).toContain("4 sessions");
		expect(slotAddedMessage(1)).toContain("1 session ");
		expect(slotAddedMessage(0)).toContain("0 sessions");
	});
	it("slot saved matches the description's example", () => {
		expect(slotSavedMessage(3, 1)).toBe("Saved. 3 upcoming sessions updated. 1 booked session kept its old time.");
	});
	it("slot saved omits the kept sentence when none, and handles plurals", () => {
		expect(slotSavedMessage(3, 0)).toBe("Saved. 3 upcoming sessions updated.");
		expect(slotSavedMessage(1, 0)).toBe("Saved. 1 upcoming session updated.");
		expect(slotSavedMessage(2, 2)).toContain("2 booked sessions kept their old time.");
	});
	it("slot removed says how many booked sessions were kept", () => {
		expect(slotRemovedMessage(0)).toBe("Session removed from the schedule.");
		expect(slotRemovedMessage(0)).not.toMatch(/kept/);
		expect(slotRemovedMessage(1)).toMatch(/1 booked session kept/);
		expect(slotRemovedMessage(3)).toMatch(/3 booked sessions kept/);
	});
});
