import { describe, expect, it } from "vitest";
import { DOG_CAP_MESSAGE, DOG_CAP_NOTE, DOG_GONE_MESSAGE, DOG_SAVE_FAILED_MESSAGE, MAX_DOGS, formatDogAge } from "@/lib/dogs/dog-rules";

describe("formatDogAge", () => {
	it("says under 1 year for 0, 1 year for 1 and plural years otherwise", () => {
		expect(formatDogAge(0)).toBe("under 1 year");
		expect(formatDogAge(1)).toBe("1 year");
		expect(formatDogAge(2)).toBe("2 years");
		expect(formatDogAge(30)).toBe("30 years");
	});
});

describe("dog rules", () => {
	it("caps an owner at 10 dogs", () => expect(MAX_DOGS).toBe(10));
	it("uses the description's wording", () => {
		expect(DOG_CAP_MESSAGE).toBe("You can have up to 10 dogs. Remove one to add another.");
		expect(DOG_CAP_NOTE).toBe("You have 10 dogs, the most one account can hold. Remove one to add another.");
		expect(DOG_GONE_MESSAGE).toBe("This dog is no longer on your account.");
		expect(DOG_SAVE_FAILED_MESSAGE).toBe("We could not save your dog. Try again in a moment.");
	});
});
