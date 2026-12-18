import { describe, expect, it } from "vitest";
import { toError } from "@/lib/to-error";

describe("toError", () => {
	it("returns an Error unchanged", () => {
		const error = new Error("boom");
		expect(toError(error)).toBe(error);
	});

	it("wraps other values", () => {
		expect(toError("boom").message).toBe("boom");
	});
});
