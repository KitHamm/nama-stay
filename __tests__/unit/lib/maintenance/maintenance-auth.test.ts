import { describe, expect, it } from "vitest";
import { checkMaintenanceAuth } from "@/lib/maintenance/maintenance-auth";

const SECRET = "s".repeat(32);

describe("checkMaintenanceAuth", () => {
	it("accepts the exact bearer secret", () => {
		expect(checkMaintenanceAuth(`Bearer ${SECRET}`, SECRET)).toBe("ok");
	});

	it("accepts a longer secret", () => {
		const long = "k".repeat(64);
		expect(checkMaintenanceAuth(`Bearer ${long}`, long)).toBe("ok");
	});

	it.each([null, "", SECRET, `bearer ${SECRET}`, `Basic ${SECRET}`, `Bearer  ${SECRET}`, `Bearer ${SECRET} `])(
		"denies header %j",
		(header) => {
			expect(checkMaintenanceAuth(header, SECRET)).toBe("denied");
		},
	);

	it("denies a wrong token of the same length, a prefix and an extension", () => {
		expect(checkMaintenanceAuth(`Bearer ${"x".repeat(32)}`, SECRET)).toBe("denied");
		expect(checkMaintenanceAuth(`Bearer ${SECRET.slice(0, 31)}`, SECRET)).toBe("denied");
		expect(checkMaintenanceAuth(`Bearer ${SECRET}x`, SECRET)).toBe("denied");
	});

	it.each([undefined, "", "short", "s".repeat(31)])("refuses every call when the secret is %j", (secret) => {
		expect(checkMaintenanceAuth(`Bearer ${secret ?? ""}`, secret)).toBe("not-configured");
		expect(checkMaintenanceAuth(null, secret)).toBe("not-configured");
	});
});
